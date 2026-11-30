import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "./auth.js";
import { Company as CompanyModel, ActivityLog as ActivityLogModel, IpUsage as IpUsageModel } from "../db/models.js";
import { getClientIp } from "../lib/ip.js";

const FREE_WINDOW_MS = 12 * 60 * 60 * 1000;
const FREE_USAGE_LIMIT = 3;

function recordFreeIpUsageOnSuccess(
  res: Response,
  ip: string,
  feature: "ats_check" | "ats_tailor" | "coldmail_generate" | "company_lead",
  userId: string
) {
  if (ip === "unknown") return;
  res.once("finish", () => {
    if (res.statusCode >= 200 && res.statusCode < 400) {
      IpUsageModel.create({
        ip,
        scope: "free",
        feature,
        userId,
      }).catch((err) => {
        console.error("Error recording free IP usage:", err);
      });
    }
  });
}

// 1. Resume upload limit middleware (Vault is completely free & unlimited)
export async function checkResumeLimit(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  return next();
}

// 2. Cold email rolling 12-hour limit middleware (per account & per IP)
export async function checkColdMailLimit(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (req.user.plan === "pro" || req.user.isDemo) {
    return next();
  }

  try {
    const twelveHoursAgo = new Date(Date.now() - FREE_WINDOW_MS);
    const isGenerating = req.path.startsWith("/generate");
    const ipFeature = isGenerating ? "coldmail_generate" : "company_lead";
    const ip = getClientIp(req);

    const [userCount, ipUsages] = await Promise.all([
      isGenerating
        ? ActivityLogModel.countDocuments({
            userId: req.user.id,
            type: "coldmail_generate",
            createdAt: { $gte: twelveHoursAgo },
          })
        : CompanyModel.countDocuments({
            userId: req.user.id,
            createdAt: { $gte: twelveHoursAgo },
          }),
      ip !== "unknown"
        ? IpUsageModel.find({
            ip,
            scope: "free",
            feature: ipFeature,
            createdAt: { $gte: twelveHoursAgo },
          })
            .sort({ createdAt: 1 })
            .limit(FREE_USAGE_LIMIT)
            .lean()
        : Promise.resolve([]),
    ]);

    if (userCount >= FREE_USAGE_LIMIT || ipUsages.length >= FREE_USAGE_LIMIT) {
      const unlockAt =
        ipUsages.length >= FREE_USAGE_LIMIT && ipUsages[0]?.createdAt
          ? new Date(new Date(ipUsages[0].createdAt).getTime() + FREE_WINDOW_MS).toISOString()
          : undefined;
      return res.status(403).json({
        error: "Daily cold email limit reached.",
        code: "LIMIT_EMAILS_EXCEEDED",
        message: isGenerating
          ? "Free tier is limited to 3 cold email generations per 12 hours per account and IP. Please upgrade to Pro for unlimited generations."
          : "Free tier is limited to 3 new company leads per 12 hours per account and IP. Please upgrade to Pro for unlimited leads.",
        ...(unlockAt ? { unlockAt } : {}),
      });
    }

    recordFreeIpUsageOnSuccess(res, ip, ipFeature, req.user.id);
    next();
  } catch (error) {
    console.error("Error checking cold email limit:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// 3. ATS check limit middleware (12-hour rolling window, per account & per IP)
export async function checkAtsLimit(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (req.user.plan === "pro" || req.user.isDemo) {
    return next();
  }

  try {
    const twelveHoursAgo = new Date(Date.now() - FREE_WINDOW_MS);
    const ip = getClientIp(req);

    const [userChecks, ipChecks] = await Promise.all([
      ActivityLogModel.find({
        userId: req.user.id,
        type: "ats_check",
        createdAt: { $gte: twelveHoursAgo },
      })
        .sort({ createdAt: 1 })
        .limit(FREE_USAGE_LIMIT)
        .lean(),
      ip !== "unknown"
        ? IpUsageModel.find({
            ip,
            scope: "free",
            feature: "ats_check",
            createdAt: { $gte: twelveHoursAgo },
          })
            .sort({ createdAt: 1 })
            .limit(FREE_USAGE_LIMIT)
            .lean()
        : Promise.resolve([]),
    ]);

    if (userChecks.length >= FREE_USAGE_LIMIT || ipChecks.length >= FREE_USAGE_LIMIT) {
      const oldest = userChecks.length >= FREE_USAGE_LIMIT ? userChecks[0] : ipChecks[0];
      const unlockAt = new Date(new Date(oldest.createdAt).getTime() + FREE_WINDOW_MS).toISOString();
      return res.status(403).json({
        error: "Resume check limit reached.",
        code: "LIMIT_ATS_EXCEEDED",
        message: "Free tier is limited to 3 ATS checks per 12 hours per account and IP. Please upgrade to Pro for unlimited checks.",
        unlockAt,
      });
    }

    recordFreeIpUsageOnSuccess(res, ip, "ats_check", req.user.id);
    next();
  } catch (error) {
    console.error("Error checking ATS limit:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// 4. Resume tailoring limit middleware (12-hour rolling window, per account & per IP)
export async function checkTailorLimit(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (req.user.plan === "pro" || req.user.isDemo) {
    return next();
  }

  try {
    const twelveHoursAgo = new Date(Date.now() - FREE_WINDOW_MS);
    const ip = getClientIp(req);

    const [userTailors, ipTailors] = await Promise.all([
      ActivityLogModel.find({
        userId: req.user.id,
        type: "ats_tailor",
        createdAt: { $gte: twelveHoursAgo },
      })
        .sort({ createdAt: 1 })
        .limit(FREE_USAGE_LIMIT)
        .lean(),
      ip !== "unknown"
        ? IpUsageModel.find({
            ip,
            scope: "free",
            feature: "ats_tailor",
            createdAt: { $gte: twelveHoursAgo },
          })
            .sort({ createdAt: 1 })
            .limit(FREE_USAGE_LIMIT)
            .lean()
        : Promise.resolve([]),
    ]);

    if (userTailors.length >= FREE_USAGE_LIMIT || ipTailors.length >= FREE_USAGE_LIMIT) {
      const oldest = userTailors.length >= FREE_USAGE_LIMIT ? userTailors[0] : ipTailors[0];
      const unlockAt = new Date(new Date(oldest.createdAt).getTime() + FREE_WINDOW_MS).toISOString();
      return res.status(403).json({
        error: "Resume tailor limit reached.",
        code: "LIMIT_TAILOR_EXCEEDED",
        message: "Free tier is limited to 3 resume tailorings per 12 hours per account and IP. Please upgrade to Pro for unlimited tailoring.",
        unlockAt,
      });
    }

    recordFreeIpUsageOnSuccess(res, ip, "ats_tailor", req.user.id);
    next();
  } catch (error) {
    console.error("Error checking tailor limit:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}
