import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "./auth.js";
import { ActivityLog as ActivityLogModel, IpUsage as IpUsageModel, User as UserModel } from "../db/models.js";
import { getClientIp } from "../lib/ip.js";

const DEMO_FEATURE_LIMIT = 3;

/**
 * Middleware that checks if a user is a demo user and verifies session expiry.
 */
export async function verifyDemoSession(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user || !req.user.isDemo) {
    return next();
  }

  try {
    const user = await UserModel.findById(req.user.id).select("demoExpiresAt").lean();
    if (!user) {
      return res.status(401).json({
        error: "Demo session expired.",
        code: "DEMO_EXPIRED",
        message: "Your demo session has expired. Sign in to keep going."
      });
    }

    if (user.demoExpiresAt && new Date() > new Date(user.demoExpiresAt)) {
      return res.status(401).json({
        error: "Demo session expired.",
        code: "DEMO_EXPIRED",
        message: "Your 25-minute demo session has ended. Create a free account to continue!"
      });
    }

    next();
  } catch (err) {
    console.error("Error verifying demo session:", err);
    next();
  }
}

/**
 * Blocks demo users completely from accessing sensitive or permanent actions
 * (sending emails, modifying settings, billing, exporting data, connecting Gmail, etc.)
 */
export function blockDemo(actionDescription = "This feature is locked in Demo mode.") {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (req.user && req.user.isDemo) {
      return res.status(403).json({
        error: actionDescription,
        code: "DEMO_LIMIT_REACHED",
        message: `${actionDescription} Sign up with Google to unlock full access.`
      });
    }
    next();
  };
}

/**
 * Enforces per-feature limits for demo users (3 uses per feature, tracked per user & per IP):
 * - 3 ATS checks
 * - 3 Resume tailors
 * - 3 Cold email generations
 * - 3 Resume uploads
 */
export function checkDemoQuota(feature: "ats_check" | "ats_tailor" | "coldmail_generate" | "resume_upload") {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !req.user.isDemo) {
      return next();
    }

    try {
      const ip = getClientIp(req);
      const [userCount, ipCount] = await Promise.all([
        ActivityLogModel.countDocuments({
          userId: req.user.id,
          type: { $in: [feature, `demo_${feature}`] }
        }),
        ip !== "unknown"
          ? IpUsageModel.countDocuments({
              ip,
              scope: "demo",
              feature
            })
          : Promise.resolve(0)
      ]);

      if (Math.max(userCount, ipCount) >= DEMO_FEATURE_LIMIT) {
        const featureNames: Record<string, string> = {
          ats_check: "ATS check",
          ats_tailor: "resume tailor",
          coldmail_generate: "cold email draft",
          resume_upload: "resume upload"
        };
        const name = featureNames[feature] || "action";

        return res.status(403).json({
          error: `Demo limit reached for ${name}.`,
          code: "DEMO_LIMIT_REACHED",
          message: `Demo users get ${DEMO_FEATURE_LIMIT} free ${name}s per IP. Sign in with Google to continue!`
        });
      }

      if (ip !== "unknown") {
        res.once("finish", () => {
          if (res.statusCode >= 200 && res.statusCode < 400) {
            IpUsageModel.create({
              ip,
              scope: "demo",
              feature,
              userId: req.user?.id
            }).catch((err) => {
              console.error("Error recording demo IP usage:", err);
            });
          }
        });
      }

      next();
    } catch (err) {
      console.error("Error checking demo quota:", err);
      next();
    }
  };
}
