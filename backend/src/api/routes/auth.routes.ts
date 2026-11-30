import { Router, Request, Response } from "express";
import axios from "axios";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { User, Company, Application, ResumeVault, ActivityLog, IpUsage } from "../../db/models.js";
import { env } from "../../config/env.js";
import { requireAuth, AuthenticatedRequest } from "../../middleware/auth.js";
import { connectDB } from "../../db/connection.js";
import { sendWelcomeMail, sendUpgradeMail } from "../../automation/coldmail/mailSender.js";
import { logger } from "../../lib/logger.js";
import { getClientIp } from "../../lib/ip.js";
import { logAudit } from "../../lib/audit.js";
import mongoose from "mongoose";

const router = Router();

const DEMO_SESSION_IP_LIMIT = 3;

interface RateEntry {
  count: number;
  resetAt: number;
}

function createIpRateLimiter(maxRequests: number, windowMs: number, maxEntries = 5000) {
  const store = new Map<string, RateEntry>();

  return (req: Request): { allowed: boolean; retryAfterSec: number } => {
    const now = Date.now();
    if (store.size >= maxEntries) {
      for (const [key, entry] of store) {
        if (entry.resetAt <= now) store.delete(key);
      }
      if (store.size >= maxEntries) {
        const oldestKey = store.keys().next().value;
        if (oldestKey !== undefined) store.delete(oldestKey);
      }
    }

    const ip = getClientIp(req);
    const current = store.get(ip);
    if (!current || current.resetAt <= now) {
      store.set(ip, { count: 1, resetAt: now + windowMs });
      return { allowed: true, retryAfterSec: 0 };
    }

    if (current.count >= maxRequests) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
      };
    }

    current.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  };
}

const demoRateLimiter = createIpRateLimiter(25, 15 * 60 * 1000);
const authRateLimiter = createIpRateLimiter(40, 15 * 60 * 1000);

const DEMO_CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
let lastDemoCleanupAt = 0;
let demoCleanupInFlight: Promise<void> | null = null;

// Throttled sweep for any legacy expired demo accounts whose child docs lack TTL
function triggerDemoCleanupIfDue(): void {
  const now = Date.now();
  if (demoCleanupInFlight || now - lastDemoCleanupAt < DEMO_CLEANUP_INTERVAL_MS) {
    return;
  }
  lastDemoCleanupAt = now;
  demoCleanupInFlight = (async () => {
    try {
      const expiredUsers = await User.find({
        isDemo: true,
        demoExpiresAt: { $lt: new Date() },
      })
        .select("_id")
        .limit(50)
        .lean();

      if (expiredUsers.length > 0) {
        const ids = expiredUsers.map((u) => u._id);
        await Promise.all([
          Company.deleteMany({ userId: { $in: ids } }),
          Application.deleteMany({ userId: { $in: ids } }),
          ResumeVault.deleteMany({ userId: { $in: ids } }),
          ActivityLog.deleteMany({ userId: { $in: ids } }),
          User.deleteMany({ _id: { $in: ids } }),
        ]);
      }
    } catch (err) {
      logger.warn("Demo data cleanup warning:", { error: String(err) });
    } finally {
      demoCleanupInFlight = null;
    }
  })();
}

function serializePublicUser(user: any) {
  return {
    id: user._id.toString(),
    email: user.email,
    fullName: user.fullName || "",
    profilePic: user.profilePic || "",
    plan: user.plan || "free",
    createdAt: user.createdAt,
  };
}

function signAuthJwt(user: any): string {
  return jwt.sign(
    {
      id: user._id.toString(),
      email: user.email,
      plan: user.plan || "free",
      fullName: user.fullName || "",
    },
    env.JWT_SECRET,
    { expiresIn: "7d" }
  );
}

// GET /ping (Health check to wake up the serverless function & database)
router.get("/ping", async (_req, res) => {
  try {
    const dbStatus = mongoose.connection.readyState === 1 ? "connected" : "disconnected";
    res.json({ status: "ok", database: dbStatus, timestamp: new Date() });
  } catch (err) {
    res.status(500).json({ status: "error", message: err instanceof Error ? err.message : String(err) });
  }
});

// 0. POST /demo (Ephemeral guest demo user with sample data)
router.post("/demo", async (req, res) => {
  const limit = demoRateLimiter(req);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSec));
    return res.status(429).json({ error: "Too many demo sessions created from this network. Please wait a few minutes and try again." });
  }

  try {
    await connectDB();
    triggerDemoCleanupIfDue();

    const ip = getClientIp(req);
    if (ip !== "unknown") {
      const priorDemoSessions = await IpUsage.countDocuments({
        ip,
        scope: "demo",
        feature: "demo_session",
      });
      if (priorDemoSessions >= DEMO_SESSION_IP_LIMIT) {
        return res.status(403).json({
          error: "Demo limit reached for this network.",
          code: "DEMO_ALREADY_USED",
          message: `You have already used all ${DEMO_SESSION_IP_LIMIT} free demo sessions from this IP address. Continue with Google to get your free account.`,
        });
      }
    }

    const now = Date.now();
    const demoUserId = new mongoose.Types.ObjectId();
    const randomHex = crypto.randomBytes(6).toString("hex");
    const demoEmail = `demo-${randomHex}@outly.demo`;
    const demoPasswordHash = `!demo-${crypto.randomBytes(16).toString("hex")}`;
    const demoLifespanMs = 25 * 60 * 1000;
    const expiresAt = new Date(now + demoLifespanMs);
    const createdAt = new Date(now);
    const demoPic = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&h=256&q=80";

    await Promise.all([
      User.create({
        _id: demoUserId,
        email: demoEmail,
        passwordHash: demoPasswordHash,
        fullName: "Alex (Demo)",
        profilePic: demoPic,
        role: "demo",
        isDemo: true,
        demoExpiresAt: expiresAt,
        plan: "free",
        createdAt,
      }),
      ResumeVault.create({
        userId: demoUserId,
        filename: "Alex_Morgan_Senior_Software_Engineer.pdf",
        label: "Target: Staff / Lead Engineer",
        demoExpiresAt: expiresAt,
        content: `Alex Morgan
Staff Full-Stack Engineer
San Francisco, CA | alex@example.com | github.com/alexmorgan

SUMMARY
Staff Full-Stack Engineer with 7+ years of experience architecting high-throughput distributed systems and responsive React web applications. Proven track record reducing p99 latency by 42% and scaling platforms to 50M+ daily events.

TECHNICAL SKILLS
Languages: TypeScript, JavaScript, Python, Go, SQL
Frontend: React, Next.js, Redux, Tailwind CSS, Framer Motion
Backend: Node.js, Express, PostgreSQL, MongoDB, Redis, REST, GraphQL
DevOps & Cloud: AWS (ECS, S3, RDS), Docker, GitHub Actions, Microservices

WORK EXPERIENCE
Staff Software Engineer | Acme Cloud Systems (2022 - Present)
- Architected event-driven microservices processing 50M+ requests/day with 99.99% uptime.
- Led the redesign of core frontend dashboards in React/TypeScript, cutting load times by 55%.
- Mentored 6 mid-level and senior engineers, improving team shipping velocity by 30%.

Senior Full-Stack Engineer | HyperScale Tech (2019 - 2022)
- Built automated cold outreach pipelines with Express and BullMQ, handling 100k+ emails monthly.
- Optimized Elasticsearch search queries, reducing response times from 450ms to 75ms.

EDUCATION
B.S. in Computer Science | UC Berkeley (2015 - 2019)`,
        is_default: 1,
      }),
      ActivityLog.create({
        userId: demoUserId,
        type: "demo_seed_ats_check",
        message: "Scored resume for 'Staff Full-Stack Engineer' (ATS Score: 88%)",
        meta: JSON.stringify({ score: 88, target: "Staff Full-Stack Engineer" }),
        demoExpiresAt: expiresAt,
      }),
      Company.insertMany([
        {
          userId: demoUserId,
          company_name: "Stripe",
          role: "Staff Infrastructure Engineer",
          hr_email: "recruiting-team@stripe-demo.fake",
          target_person_name: "Sarah Chen",
          target_person_role: "Head of Infrastructure Recruiting",
          status: "drafted",
          generated_subject: "Quick note on Stripe's core payment reliability & high-throughput scaling",
          generated_mail: "Hi Sarah,\n\nI've been following Stripe's latest architecture notes on global idempotency and was really impressed by how the core billing engines handle cross-region consistency.\n\nAt my current role, I led the pipeline redesign that cut p99 latency by 42% across 50M daily events. Would love to connect briefly if your infrastructure group is exploring staff talent.\n\nBest,\nAlex",
          personalization_hook: "Spoke about global idempotency and low-latency distributed pipeline scale.",
          demoExpiresAt: expiresAt,
        },
        {
          userId: demoUserId,
          company_name: "Linear",
          role: "Product Engineer",
          hr_email: "careers@linear-demo.fake",
          target_person_name: "Karri Saarinen",
          target_person_role: "Design & Product Lead",
          status: "pending",
          generated_subject: "Crafting fluid, keyboard-first web interfaces",
          generated_mail: "Hi Karri,\n\nLinear's obsession with sub-50ms UI response times and tactile interaction details sets the industry standard. I've spent the past 4 years building high-frequency React/TypeScript apps with extreme focus on render performance.\n\nWould love 10 minutes to share how I can contribute to upcoming projects.\n\nCheers,\nAlex",
          personalization_hook: "Focus on keyboard-first design and 60fps interaction polish.",
          demoExpiresAt: expiresAt,
        },
        {
          userId: demoUserId,
          company_name: "OpenAI",
          role: "Full-Stack AI Platform Engineer",
          hr_email: "talent@openai-demo.fake",
          target_person_name: "David Kim",
          target_person_role: "Engineering Manager",
          status: "replied",
          sent_at: new Date(now - 24 * 60 * 60 * 1000),
          reply_detected_at: new Date(now - 4 * 60 * 60 * 1000),
          generated_subject: "Scaling real-time generative interfaces",
          generated_mail: "Hi David, saw the Canvas launch — inspiring design. I would love to connect about low-latency streaming UX.",
          demoExpiresAt: expiresAt,
        },
      ]),
      Application.insertMany([
        {
          userId: demoUserId,
          company: "Google",
          role: "Staff Software Engineer",
          stage: "interview",
          resume_version_used: "Alex_Morgan_Senior_Software_Engineer.pdf",
          notes: "Round 2 technical architecture interview scheduled for tomorrow 10:00 AM PST.",
          demoExpiresAt: expiresAt,
        },
        {
          userId: demoUserId,
          company: "Linear",
          role: "Product Engineer",
          stage: "applied",
          resume_version_used: "Alex_Morgan_Senior_Software_Engineer.pdf",
          notes: "Takehome submitted. Awaiting feedback from engineering team.",
          demoExpiresAt: expiresAt,
        },
        {
          userId: demoUserId,
          company: "Stripe",
          role: "Senior Fullstack Engineer",
          stage: "offer",
          resume_version_used: "Alex_Morgan_Senior_Software_Engineer.pdf",
          notes: "Offer extended: $210k base + equity. Decision deadline next Friday.",
          demoExpiresAt: expiresAt,
        },
      ]),
      ...(ip !== "unknown"
        ? [
            IpUsage.create({
              ip,
              scope: "demo",
              feature: "demo_session",
              userId: demoUserId,
            }),
          ]
        : []),
    ]);

    const token = jwt.sign(
      {
        id: demoUserId.toString(),
        email: demoEmail,
        plan: "free",
        role: "demo",
        isDemo: true,
        fullName: "Alex (Demo)",
        demoExpiresAt: expiresAt.toISOString(),
      },
      env.JWT_SECRET,
      { expiresIn: "25m" }
    );

    logAudit({
      req,
      userId: demoUserId.toString(),
      userEmail: demoEmail,
      userName: "Alex (Demo)",
      isDemo: true,
      category: "auth",
      action: "demo_start",
      summary: "Started Try Demo session",
    });

    res.status(201).json({
      token,
      user: {
        id: demoUserId.toString(),
        email: demoEmail,
        fullName: "Alex (Demo)",
        profilePic: demoPic,
        plan: "free",
        role: "demo",
        isDemo: true,
        demoExpiresAt: expiresAt.toISOString(),
        createdAt,
      },
    });
  } catch (error) {
    logger.error("Demo creation error:", { error: error instanceof Error ? error.stack || error.message : error });
    res.status(500).json({ error: "Failed to create demo session. Please try again." });
  }
});

// 1. SIGNUP
router.post("/signup", async (req, res) => {
  const limit = authRateLimiter(req);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSec));
    return res.status(429).json({ error: "Too many sign-up attempts. Please try again shortly." });
  }

  try {
    const { email, password, fullName } = req.body;

    if (typeof email !== "string" || typeof password !== "string") {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const emailNormalized = email.toLowerCase().trim();
    if (emailNormalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalized)) {
      return res.status(400).json({ error: "Enter a valid email address." });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: "Password must be between 8 and 128 characters." });
    }
    if (fullName !== undefined && (typeof fullName !== "string" || fullName.trim().length > 80)) {
      return res.status(400).json({ error: "Name must be 80 characters or fewer." });
    }

    const existingUser = await User.findOne({ email: emailNormalized }).select("_id").lean();
    if (existingUser) {
      return res.status(409).json({ error: "An account with this email already exists. Sign in instead." });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = new User({
      email: emailNormalized,
      passwordHash,
      fullName: fullName?.trim() || "",
      plan: "free",
    });

    await user.save();

    sendWelcomeMail(user.email, user.fullName || undefined).catch((err) =>
      console.error("Welcome email trigger error:", err)
    );

    const token = signAuthJwt(user);
    logAudit({
      req,
      userId: user._id.toString(),
      userEmail: user.email,
      userName: user.fullName || "",
      isDemo: false,
      category: "auth",
      action: "signup_email",
      summary: `Signed up with email (${user.email})`,
    });

    res.status(201).json({
      token,
      user: serializePublicUser(user),
    });
  } catch (error) {
    logger.error("Signup error:", { error: error instanceof Error ? error.stack || error.message : error });
    const anyErr = error as any;
    if (anyErr && (anyErr.code === 11000 || (anyErr.name === "MongoError" && anyErr.code === 11000))) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    res.status(500).json({ error: "Failed to create user account." });
  }
});

// 2. LOGIN
router.post("/google", async (req, res) => {
  const limit = authRateLimiter(req);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSec));
    return res.status(429).json({ error: "Too many sign-in attempts. Please try again shortly." });
  }

  try {
    const { access_token: accessToken, credential } = req.body;
    const googleToken = accessToken ?? credential;

    if (!googleToken) {
      return res.status(400).json({ error: "Missing Google credential." });
    }

    if (!env.GOOGLE_CLIENT_ID) {
      logger.error("Google login is not configured: GOOGLE_CLIENT_ID is missing.");
      return res.status(500).json({ error: "Google sign-in is not configured on the server." });
    }

    const isIdToken = typeof googleToken === "string" && googleToken.split(".").length === 3;
    const googleHttpTimeoutMs = 5000;

    const tokenInfoPromise = axios.get("https://oauth2.googleapis.com/tokeninfo", {
      params: isIdToken ? { id_token: googleToken } : { access_token: googleToken },
      timeout: googleHttpTimeoutMs,
    });
    const userInfoPromise = !isIdToken
      ? axios
          .get("https://openidconnect.googleapis.com/v1/userinfo", {
            headers: { Authorization: `Bearer ${googleToken}` },
            timeout: googleHttpTimeoutMs,
          })
          .catch(() =>
            axios.get("https://www.googleapis.com/oauth2/v3/userinfo", {
              headers: { Authorization: `Bearer ${googleToken}` },
              timeout: googleHttpTimeoutMs,
            })
          )
      : Promise.resolve(null);

    const [tokenInfoResponse, userInfoResponse] = await Promise.all([tokenInfoPromise, userInfoPromise]);
    const tokenInfo = tokenInfoResponse.data as {
      email?: string;
      email_verified?: boolean | string;
      aud?: string;
      issued_to?: string;
      audience?: string;
      azp?: string;
      name?: string;
      picture?: string;
    };
    const tokenAudience = tokenInfo.aud || tokenInfo.issued_to || tokenInfo.audience || tokenInfo.azp;
    if (!tokenAudience || tokenAudience !== env.GOOGLE_CLIENT_ID) {
      logger.warn("Rejected Google credential for an unexpected OAuth client.");
      return res.status(401).json({ error: "Google sign-in used a different OAuth client. Please try again." });
    }

    const payload = userInfoResponse ? { ...tokenInfo, ...userInfoResponse.data } : tokenInfo;
    if (!payload.email || !(payload.email_verified === true || payload.email_verified === "true")) {
      return res.status(400).json({ error: "Invalid Google credential." });
    }

    const emailNormalized = payload.email.toLowerCase();
    const googlePhoto = payload.picture || "";
    let user: any = await User.findOne({ email: emailNormalized }).lean();

    if (!user) {
      const oauthPlaceholderHash = `!oauth-${crypto.randomBytes(16).toString("hex")}`;
      try {
        const created = await User.create({
          email: emailNormalized,
          passwordHash: oauthPlaceholderHash,
          fullName: payload.name || "",
          profilePic: googlePhoto,
          plan: "free",
        });
        user = created;
        sendWelcomeMail(created.email, created.fullName || undefined).catch((err) =>
          console.error("Google welcome email trigger error:", err)
        );
      } catch (createErr: any) {
        if (createErr?.code === 11000) {
          user = await User.findOne({ email: emailNormalized }).lean();
        } else {
          throw createErr;
        }
      }
    } else {
      const updates: Record<string, string> = {};
      if (googlePhoto && user.profilePic !== googlePhoto) {
        updates.profilePic = googlePhoto;
        user.profilePic = googlePhoto;
      }
      if (payload.name && user.fullName !== payload.name) {
        updates.fullName = payload.name;
        user.fullName = payload.name;
      }
      if (Object.keys(updates).length > 0) {
        await User.updateOne({ _id: user._id }, { $set: updates });
      }
    }

    if (!user) {
      return res.status(500).json({ error: "Failed to log in with Google." });
    }

    const token = signAuthJwt(user);
    logAudit({
      req,
      userId: user._id.toString(),
      userEmail: user.email,
      userName: user.fullName || "",
      isDemo: false,
      category: "auth",
      action: "login_google",
      summary: `Signed in with Google (${user.email})`,
    });
    res.json({
      token,
      user: serializePublicUser(user),
    });
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const upstreamStatus = error.response?.status;
      if (upstreamStatus === 400 || upstreamStatus === 401) {
        return res.status(401).json({ error: "Google sign-in session expired or is invalid. Please try again." });
      }
      if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
        return res.status(504).json({ error: "Google sign-in timed out. Please try again." });
      }
    }
    logger.error("Google login error:", { error: error instanceof Error ? error.stack || error.message : error });
    res.status(500).json({ error: "Failed to log in with Google." });
  }
});

router.post("/login", async (req, res) => {
  const limit = authRateLimiter(req);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSec));
    return res.status(429).json({ error: "Too many sign-in attempts. Please try again shortly." });
  }

  try {
    const { email, password } = req.body;

    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const emailNormalized = email.toLowerCase().trim();
    if (emailNormalized.length > 254) {
      return res.status(400).json({ error: "Enter a valid email address." });
    }

    const user = await User.findOne({ email: emailNormalized })
      .select("email passwordHash fullName profilePic plan isDemo createdAt")
      .lean();
    if (!user || user.isDemo || !user.passwordHash || user.passwordHash.startsWith("!")) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const token = signAuthJwt(user);
    logAudit({
      req,
      userId: user._id.toString(),
      userEmail: user.email,
      userName: user.fullName || "",
      isDemo: false,
      category: "auth",
      action: "login_email",
      summary: `Signed in with email (${user.email})`,
    });
    res.json({
      token,
      user: serializePublicUser(user),
    });
  } catch (error) {
    logger.error("Login error:", { error: error instanceof Error ? error.stack || error.message : error });
    res.status(500).json({ error: "Failed to log in." });
  }
});

// 3. GET CURRENT USER PROFILE
router.get("/me", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const user = await User.findById(req.user.id).select("-passwordHash").lean();
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    res.json({
      user: {
        ...serializePublicUser(user),
        role: (user as any).role || "user",
        isDemo: Boolean((user as any).isDemo),
        demoExpiresAt: (user as any).demoExpiresAt,
      },
    });
  } catch (error) {
    console.error("Get profile error:", error);
    res.status(500).json({ error: "Failed to retrieve user session." });
  }
});

router.get("/gmail/url", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (req.user?.isDemo) {
    return res.status(403).json({
      error: "Connecting Gmail is not permitted in demo mode.",
      code: "DEMO_LIMIT_REACHED",
      message: "Gmail connection is locked for guest demo accounts. Sign up with Google to connect your real Gmail account."
    });
  }

  const { google } = await import("googleapis");
  const oauth2Client = new google.auth.OAuth2(
    env.GMAIL_CLIENT_ID,
    env.GMAIL_CLIENT_SECRET,
    env.GMAIL_REDIRECT_URI
  );
  const url = oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: [
      "https://mail.google.com/",
      "https://www.googleapis.com/auth/gmail.send",
      "https://www.googleapis.com/auth/gmail.compose",
      "https://www.googleapis.com/auth/gmail.modify",
    ],
  });
  res.json({ url });
});

router.get("/gmail/callback", async (req, res) => {
  try {
    const code = req.query.code as string;
    if (!code) return res.status(400).send("No code provided");

    const { google } = await import("googleapis");
    const oauth2Client = new google.auth.OAuth2(
      env.GMAIL_CLIENT_ID,
      env.GMAIL_CLIENT_SECRET,
      env.GMAIL_REDIRECT_URI
    );
    const { tokens } = await oauth2Client.getToken(code);
    res.send(`
      <h2>Gmail Authorization Successful!</h2>
      <p>Here is your Refresh Token (Copy and add this to your backend .env file as <b>GMAIL_REFRESH_TOKEN</b>):</p>
      <pre style="background: #eee; padding: 10px; border-radius: 5px; word-break: break-all;">${tokens.refresh_token || tokens.access_token}</pre>
    `);
  } catch (e) {
    res.status(500).send("Gmail Auth failed: " + String(e));
  }
});

router.post("/upgrade", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    if (req.user.isDemo) {
      return res.status(403).json({
        error: "Cannot upgrade demo user directly.",
        code: "DEMO_LIMIT_REACHED",
        message: "Please sign in with your real Google account to subscribe to Outly Pro."
      });
    }

    const { plan } = req.body;
    const targetPlan = plan === "pro" ? "pro" : "free";

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { 
        $set: { 
          plan: targetPlan,
          planExpiresAt: targetPlan === "pro" ? new Date(Date.now() + 100 * 365 * 24 * 60 * 60 * 1000) : null
        } 
      },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    if (targetPlan === "pro") {
      sendUpgradeMail(user.email, user.fullName || undefined).catch((err) =>
        console.error("Upgrade thank-you email trigger error:", err)
      );
    }

    // Sign a new token with the updated plan
    const token = jwt.sign(
      { 
        id: user._id.toString(), 
        email: user.email, 
        plan: user.plan, 
        fullName: user.fullName 
      },
      env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({
      token,
      user: {
        id: user._id.toString(),
        email: user.email,
        fullName: user.fullName,
        profilePic: user.profilePic || "",
        plan: user.plan,
        createdAt: user.createdAt
      },
      message: `Successfully updated plan to ${targetPlan}`
    });
  } catch (error) {
    console.error("Upgrade plan error:", error);
    res.status(500).json({ error: "Failed to upgrade plan." });
  }
});

export default router;
