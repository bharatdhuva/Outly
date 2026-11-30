import { Router, Response } from "express";
import { uploadCSV } from "../../middleware/upload.js";
import {
  companyQueries,
  activityQueries,
  Company,
} from "../../db/queries.js";
import { importCompaniesFromCSV } from "../../automation/coldmail/csvParser.js";
import { scrapeCompany } from "../../automation/coldmail/companyScraper.js";
import { generateMailForCompany } from "../../automation/coldmail/mailGenerator.js";
import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import { logAudit } from "../../lib/audit.js";
import { isGmailConfigured, sendColdMail } from "../../automation/coldmail/mailSender.js";
import { requireAuth, AuthenticatedRequest } from "../../middleware/auth.js";
import { checkColdMailLimit } from "../../middleware/limits.js";
import { verifyDemoSession, blockDemo, checkDemoQuota } from "../../middleware/demoGuard.js";
import { User, ActivityLog as ActivityLogModel, Company as CompanyModel } from "../../db/models.js";
import { getEditableSettings } from "../../config/appSettings.js";
import fs from "fs";

const router = Router();

// Protect all routes
router.use(requireAuth);
router.use(verifyDemoSession);

// TEMP: List duplicate companies by name and email
router.get("/duplicates", async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const all = await companyQueries.getAll(req.user.id);
    const map = new Map();
    for (const c of all) {
      const key = `${c.company_name.toLowerCase()}|${c.hr_email.toLowerCase()}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(c);
    }
    const duplicates = Array.from(map.values()).filter(arr => arr.length > 1);
    res.json({ duplicates });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

router.get("/companies", async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const companies = await companyQueries.getAll(req.user.id);
    // This list is frequently mutated from the workspace; avoid conditional
    // 304 responses that leave clients without a usable company list.
    res.set("Cache-Control", "no-store");
    res.json(companies);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

router.post("/companies", checkColdMailLimit, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const { 
      company_name, 
      website_url, 
      hr_email,
      role,
      target_person_name,
      target_person_role,
      key_skills,
      experience_level,
      sender_name,
      sender_location,
      personalization_hook
    } = req.body;
    
    if (!company_name || !hr_email) {
      return res.status(400).json({ error: "Company name and HR email are required." });
    }

    // Resolve user sender name & location if omitted
    let effectiveSenderName = sender_name?.trim();
    let effectiveSenderLocation = sender_location?.trim();
    if (!effectiveSenderName || !effectiveSenderLocation) {
      try {
        const userSettings = await getEditableSettings(req.user.id);
        const userObj = await User.findById(req.user.id);
        if (!effectiveSenderName) {
          effectiveSenderName = userSettings?.full_name?.trim() || userObj?.fullName?.trim() || "";
        }
        if (!effectiveSenderLocation) {
          effectiveSenderLocation = userSettings?.target_cities ? userSettings.target_cities.split(",")[0]?.trim() : "";
        }
      } catch (err) {
        logger.warn(`[ColdMailRoutes] Could not fetch user settings for default sender: ${err}`);
      }
    }

    const result = await companyQueries.insert(req.user.id, {
      company_name,
      website_url: website_url || null,
      hr_email,
      role: role || "Software Development Engineer",
      linkedin_url: null,
      target_person_name: target_person_name || null,
      target_person_role: target_person_role || null,
      key_skills: key_skills || null,
      experience_level: experience_level || null,
      sender_name: effectiveSenderName || null,
      sender_location: effectiveSenderLocation || null,
      status: "pending",
      scraped_context: null,
      generated_subject: null,
      generated_mail: null,
      personalization_hook: personalization_hook || null,
      sent_at: null,
      reply_detected_at: null,
      followup_sent_at: null,
      followup_status: null,
      error_message: null,
      generated_variants_json: null
    });
    logAudit({
      req,
      category: "coldmail",
      action: "company_add",
      summary: `Added company "${company_name}" (${role || "SDE"})`,
      details: { company_name, hr_email, role, target_person_name },
    });
    
    res.json({ id: result.id });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

router.post("/upload-csv", blockDemo("Uploading custom CSV leads is disabled in demo mode."), uploadCSV.single("file"), async (req: AuthenticatedRequest, res: Response) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });
  if (!req.user) {
    if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const count = await importCompaniesFromCSV(req.file.path, req.user.id);
    if (fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.json({ imported: count });
  } catch (e) {
    if (fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ error: String(e) });
  }
});

router.post("/scrape/:id", async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const id = req.params.id as string;
    const company = await companyQueries.getById(id, req.user.id);
    if (!company) return res.status(404).json({ error: "Company not found" });

    await scrapeCompany(id);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

router.post("/scrape-all", async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const pending = await companyQueries.getByStatus("pending", req.user.id);
    for (const c of pending) {
      await scrapeCompany(c.id);
    }
    res.json({ scraped: pending.length });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

router.post("/generate/:id", checkDemoQuota("coldmail_generate"), checkColdMailLimit, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const id = req.params.id as string;
    const company = await companyQueries.getById(id, req.user.id);
    if (!company) return res.status(404).json({ error: "Company not found" });

    const provider = (req.body.provider as "gemini" | "grok" | "openrouter") || "gemini";
    const providerKey = provider === "gemini"
      ? (env.GEMINI_API_KEY || env.ALTER_GEMINI_API)
      : provider === "openrouter"
        ? env.OPENROUTER_API_KEY
        : env.GROK_API_KEY;
    if (!providerKey) {
      const keyName = provider === "gemini" ? "GEMINI_API_KEY" : provider === "openrouter" ? "OPENROUTER_API_KEY" : "GROK_API_KEY";
      return res.status(503).json({
        error: `${provider} AI is not configured on the active API deployment. Add ${keyName} to the Vercel project environment and redeploy the API.`,
      });
    }
    const model = (req.body.model as string) || "gemini-2.5-flash";
    const result = await generateMailForCompany(id, provider, model);
    if (!result) {
      const updated = await companyQueries.getById(id, req.user.id);
      return res.status(500).json({
        error: updated?.error_message || "Generation failed",
      });
    }

    if (req.user) {
      await ActivityLogModel.create({
        userId: req.user.id,
        type: "coldmail_generate",
        message: `Drafted cold outreach email for ${company.company_name}`
      }).catch(() => {});
      logAudit({
        req,
        category: "coldmail",
        action: "coldmail_generate",
        summary: `Generated cold email for ${company.company_name}`,
        details: { company_name: company.company_name, companyId: id, subject: (result as any)?.subject || "" },
      });
    }

    res.json(result);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

router.post("/generate-all", checkDemoQuota("coldmail_generate"), checkColdMailLimit, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const provider = (req.body.provider as "gemini" | "grok" | "openrouter") || "gemini";
    const providerKey = provider === "gemini"
      ? (env.GEMINI_API_KEY || env.ALTER_GEMINI_API)
      : provider === "openrouter"
        ? env.OPENROUTER_API_KEY
        : env.GROK_API_KEY;
    if (!providerKey) {
      const keyName = provider === "gemini" ? "GEMINI_API_KEY" : provider === "openrouter" ? "OPENROUTER_API_KEY" : "GROK_API_KEY";
      return res.status(503).json({
        error: `${provider} AI is not configured on the active API deployment. Add ${keyName} to the Vercel project environment and redeploy the API.`,
      });
    }
    const model = (req.body.model as string) || "gemini-2.5-flash";
    const pending = await companyQueries.getByStatus("pending", req.user.id);
    const scraped = await companyQueries.getByStatus("scraped", req.user.id);
    const targets = [...pending, ...scraped];
    let count = 0;
    for (const c of targets) {
      const r = await generateMailForCompany(c.id, provider, model);
      if (r) count++;
    }
    logAudit({
      req,
      category: "coldmail",
      action: "coldmail_generate_all",
      summary: `Generated ${count} cold emails`,
      details: { generated: count },
    });
    res.json({ generated: count });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

router.patch("/companies/:id", async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const id = req.params.id as string;
    const company = await companyQueries.getById(id, req.user.id);
    if (!company) return res.status(404).json({ error: "Company not found" });

    const allowed = [
      "status", "generated_subject", "generated_mail", "personalization_hook",
      "company_name", "role", "hr_email", "website_url", "target_person_name",
      "target_person_role", "key_skills", "experience_level",
      "sender_name", "sender_location",
    ];
    const updates: Record<string, unknown> = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    await companyQueries.update(id, updates as Partial<Company>, req.user.id);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

router.delete("/companies/:id", blockDemo("Deleting sample companies is disabled in demo mode."), async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const id = req.params.id as string;
    const company = await companyQueries.getById(id, req.user.id);
    if (!company) return res.status(404).json({ error: "Not found" });
    
    await companyQueries.delete(id, req.user.id);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

router.post("/approve/:id", blockDemo("Approving emails for queue sending is disabled in demo mode."), async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const id = req.params.id as string;
    const company = await companyQueries.getById(id, req.user.id);
    if (!company) return res.status(404).json({ error: "Company not found" });

    await companyQueries.updateStatus(id, "approved", {}, req.user.id);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

router.post("/approve-all", blockDemo("Approving emails for queue sending is disabled in demo mode."), async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const approved = await companyQueries.getByStatus("mail_generated", req.user.id);
    for (const c of approved) {
      await companyQueries.updateStatus(c.id, "approved", {}, req.user.id);
    }
    res.json({ approved: approved.length });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

router.post("/send-approved", blockDemo("Sending real outreach emails is disabled in demo mode."), async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const approved = await companyQueries.getByStatus("approved", req.user.id);

    if (approved.length === 0) {
      return res.json({ sent: 0, failed: 0, skipped: 0, remainingApproved: 0 });
    }

    if (!isGmailConfigured()) {
      return res.status(503).json({
        error: "Email sending is not configured. Add Gmail OAuth credentials or a Brevo API key to the backend deployment.",
      });
    }

    // This API runs in a short-lived serverless process. The old in-memory
    // queue adapter never executed its jobs, so send a bounded batch inline.
    const now = Date.now();
    const rollingWindowStart = new Date(now - 12 * 60 * 60 * 1000);
    const sentInWindow = await CompanyModel.countDocuments({
      userId: req.user.id,
      sent_at: { $gte: rollingWindowStart },
    });
    const sentToday = await companyQueries.countMailsSentToday(req.user.id);
    const rollingLimit = req.user.plan === "pro" ? env.MAX_EMAILS_PER_DAY : 3;
    const remaining = Math.max(0, Math.min(rollingLimit - sentInWindow, env.MAX_EMAILS_PER_DAY - sentToday));

    if (remaining === 0) {
      return res.status(429).json({
        error: req.user.plan === "pro"
          ? `Daily sending limit reached (${env.MAX_EMAILS_PER_DAY} emails).`
          : "Free tier is limited to 3 sent emails per 12 hours.",
      });
    }

    const batch = approved.slice(0, Math.min(3, remaining));
    let sent = 0;
    let failed = 0;
    for (const company of batch) {
      if (await sendColdMail(company.id)) sent += 1;
      else failed += 1;
    }

    const stillApproved = await companyQueries.getByStatus("approved", req.user.id);
    return res.json({
      sent,
      failed,
      skipped: approved.length - batch.length,
      remainingApproved: stillApproved.length,
    });
  } catch (e) {
    return res.status(500).json({ error: String(e) });
  }
});

router.post("/skip/:id", async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const id = req.params.id as string;
    const company = await companyQueries.getById(id, req.user.id);
    if (!company) return res.status(404).json({ error: "Company not found" });

    await companyQueries.updateStatus(id, "skipped", {}, req.user.id);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

router.post("/create-gmail-draft/:id", blockDemo("Creating Gmail drafts is disabled in demo mode."), async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const id = req.params.id as string;
    const company = await companyQueries.getById(id, req.user.id);
    if (!company) return res.status(404).json({ error: "Company not found" });

    const { createGmailDraft } = await import("../../automation/coldmail/mailSender.js");
    const created = await createGmailDraft(id);
    if (!created) {
      return res.status(502).json({ error: "Gmail could not create the draft. Check the Gmail OAuth configuration and try again." });
    }
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

export default router;
