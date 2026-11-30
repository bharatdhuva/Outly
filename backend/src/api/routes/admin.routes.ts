import { Router, Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import {
  User,
  Company,
  Application,
  ResumeVault,
  ActivityLog,
  AuditLog,
  IpUsage,
  PageVisit,
} from "../../db/models.js";
import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";

const router = Router();

const ADMIN_ID = process.env.ADMIN_ID || "bharat05";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "bharatdhuva@565391";

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

interface AdminRequest extends Request {
  admin?: { adminId: string };
}

function requireAdmin(req: AdminRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Admin authentication required." });
  }
  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as any;
    if (!decoded?.isAdmin || !decoded?.adminId) {
      return res.status(403).json({ error: "Forbidden: invalid admin token." });
    }
    req.admin = { adminId: String(decoded.adminId) };
    next();
  } catch {
    return res.status(401).json({ error: "Admin session expired. Please sign in again." });
  }
}

// POST /api/admin/login
router.post("/login", (req: Request, res: Response) => {
  const { id, password } = req.body || {};
  if (typeof id !== "string" || typeof password !== "string") {
    return res.status(400).json({ error: "Admin ID and password are required." });
  }

  if (!safeEqual(id.trim(), ADMIN_ID) || !safeEqual(password, ADMIN_PASSWORD)) {
    return res.status(401).json({ error: "Invalid admin ID or password." });
  }

  const token = jwt.sign(
    { isAdmin: true, adminId: ADMIN_ID },
    env.JWT_SECRET,
    { expiresIn: "12h" }
  );

  res.json({ token, adminId: ADMIN_ID });
});

// GET /api/admin/overview (Read-only owner dashboard data)
router.get("/overview", requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 10), 250);

    const [
      totalVisits,
      uniqueVisitorIps,
      totalDemoSessions,
      activeDemoUsers,
      totalUsers,
      totalResumes,
      totalApplications,
      totalCompanies,
      totalAtsChecks,
      totalTailors,
      totalAuditLogs,
      recentVisits,
      recentIpUsage,
      recentUsers,
      recentResumes,
      recentApplications,
      recentCompanies,
      recentActivities,
      recentAuditLogs,
    ] = await Promise.all([
      PageVisit.countDocuments(),
      PageVisit.distinct("ip").then((ips) => ips.length),
      IpUsage.countDocuments({ scope: "demo", feature: "demo_session" }),
      User.countDocuments({ isDemo: true }),
      User.countDocuments({ isDemo: { $ne: true } }),
      ResumeVault.countDocuments(),
      Application.countDocuments(),
      Company.countDocuments(),
      ActivityLog.countDocuments({ type: "ats_check" }),
      ActivityLog.countDocuments({ type: "ats_tailor" }),
      AuditLog.countDocuments(),
      PageVisit.find()
        .sort({ createdAt: -1 })
        .limit(limit)
        .populate("userId", "email fullName isDemo")
        .lean(),
      IpUsage.find()
        .sort({ createdAt: -1 })
        .limit(limit)
        .populate("userId", "email fullName isDemo")
        .lean(),
      User.find()
        .select("email fullName profilePic role isDemo demoExpiresAt plan createdAt")
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean(),
      ResumeVault.find()
        .select("userId filename label content mimeType cloudinaryUrl is_default createdAt")
        .sort({ createdAt: -1 })
        .limit(limit)
        .populate("userId", "email fullName isDemo")
        .lean(),
      Application.find()
        .select("userId company role stage jd_url resume_version_used notes createdAt updatedAt")
        .sort({ createdAt: -1 })
        .limit(limit)
        .populate("userId", "email fullName isDemo")
        .lean(),
      Company.find()
        .select(
          "userId company_name role hr_email target_person_name target_person_role status generated_subject generated_mail sent_at reply_detected_at createdAt"
        )
        .sort({ createdAt: -1 })
        .limit(limit)
        .populate("userId", "email fullName isDemo")
        .lean(),
      ActivityLog.find()
        .sort({ createdAt: -1 })
        .limit(limit)
        .populate("userId", "email fullName isDemo")
        .lean(),
      AuditLog.find()
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean(),
    ]);

    res.json({
      counts: {
        totalVisits,
        uniqueVisitorIps,
        totalDemoSessions,
        activeDemoUsers,
        totalUsers,
        totalResumes,
        totalApplications,
        totalCompanies,
        totalAtsChecks,
        totalTailors,
        totalAuditLogs,
      },
      recentVisits,
      recentIpUsage,
      recentUsers,
      recentResumes,
      recentApplications,
      recentCompanies,
      recentActivities,
      recentAuditLogs,
    });
  } catch (error) {
    logger.error("Admin overview error:", { error: error instanceof Error ? error.message : String(error) });
    res.status(500).json({ error: "Failed to load admin overview." });
  }
});

// GET /api/admin/user/:userId (Read-only per-user inspection)
router.get("/user/:userId", requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const userId = String(req.params.userId || "").trim();
    if (!userId) {
      return res.status(400).json({ error: "userId is required." });
    }

    const [user, resumes, applications, companies, activities, auditLogs, visits, ipUsage] =
      await Promise.all([
        User.findById(userId)
          .select("email fullName profilePic role isDemo demoExpiresAt plan createdAt")
          .lean(),
        ResumeVault.find({ userId })
          .select("filename label content mimeType cloudinaryUrl is_default createdAt")
          .sort({ createdAt: -1 })
          .lean(),
        Application.find({ userId })
          .select("company role stage jd_url resume_version_used notes createdAt updatedAt")
          .sort({ createdAt: -1 })
          .lean(),
        Company.find({ userId })
          .select(
            "company_name role hr_email target_person_name target_person_role status generated_subject generated_mail sent_at reply_detected_at createdAt"
          )
          .sort({ createdAt: -1 })
          .lean(),
        ActivityLog.find({ userId }).sort({ createdAt: -1 }).limit(100).lean(),
        AuditLog.find({ userId }).sort({ createdAt: -1 }).limit(200).lean(),
        PageVisit.find({ userId }).sort({ createdAt: -1 }).limit(100).lean(),
        IpUsage.find({ userId }).sort({ createdAt: -1 }).limit(100).lean(),
      ]);

    res.json({
      user,
      resumes,
      applications,
      companies,
      activities,
      auditLogs,
      visits,
      ipUsage,
    });
  } catch (error) {
    logger.error("Admin user inspect error:", { error: error instanceof Error ? error.message : String(error) });
    res.status(500).json({ error: "Failed to load user details." });
  }
});

export default router;
