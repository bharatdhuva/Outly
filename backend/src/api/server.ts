import express from "express";
import cors from "cors";
import path from "path";
import fs from "fs";
import { env } from "../config/env.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import coldmailRoutes from "./routes/coldmail.routes.js";
import settingsRoutes from "./routes/settings.routes.js";
import logsRoutes from "./routes/logs.routes.js";
import atsRoutes from "./routes/ats.routes.js";
import applicationsRoutes from "./routes/applications.routes.js";
import resumeRoutes from "./routes/resume.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";
import scraperRoutes from "./routes/scraper.routes.js";
import authRoutes from "./routes/auth.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import { connectDB } from "../db/connection.js";
import mongoose from "mongoose";

import helmet from "helmet";
import { sanitizeNoSql } from "../middleware/sanitize.js";

const app = express();
app.set("trust proxy", 1);
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));

const allowedOrigins = [
  env.CLIENT_ORIGIN,
  "http://localhost:3000",
  "http://localhost:5173",
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (
        allowedOrigins.includes(origin) ||
        origin.endsWith(".vercel.app") ||
        origin.endsWith(".onrender.com") ||
        env.CLIENT_ORIGIN === "*"
      ) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));
app.use(sanitizeNoSql);

// Instant Health check & wake-up route (bypasses blocking DB middleware to return instant 200 OK)
app.get(["/health", "/api/health", "/api/auth/ping", "/auth/ping"], (_req, res) => {
  connectDB().catch((err) => console.error("Background DB connect error during ping:", err));
  const dbStatus = mongoose.connection.readyState === 1 ? "connected" : "connecting";
  res.json({ status: "ok", database: dbStatus, timestamp: new Date() });
});

// Ensure MongoDB connection before handling other API routes
app.use(async (_req, res, next) => {
  const connected = await connectDB();
  if (!connected) {
    return res.status(503).json({ error: "Service unavailable: database connection failed" });
  }
  next();
});

app.use("/api/auth", authRoutes);
app.use("/auth", authRoutes); // alias for compatibility with direct auth calls
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/coldmail", coldmailRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/logs", logsRoutes);
app.use("/api/ats", atsRoutes);
app.use("/api/applications", applicationsRoutes);
app.use("/api/resume", resumeRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/scraper", scraperRoutes);
app.use("/api", paymentRoutes);
app.use("/api/payment", paymentRoutes);
app.use("/api/admin", adminRoutes);

// Global JSON error handler (catches Multer file size limits and other errors)
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const errMsg = err.message || String(err);
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ error: "File too large. Maximum allowed size is 5 MB." });
  }
  res.status(err.status || 500).json({ error: errMsg });
});

// Server frontend in production
const rootDir = process.cwd().endsWith("src") ? path.resolve(process.cwd(), "..") : process.cwd();
const clientPath = path.join(rootDir, "frontend", "dist");
if (env.NODE_ENV === "production" && fs.existsSync(clientPath)) {
  app.use(express.static(clientPath));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(clientPath, "index.html"));
  });
}

export function startServer(): Promise<void> {
  return new Promise((resolve) => {
    app.listen(env.PORT, () => {
      console.log(`JobOS backend listening on http://localhost:${env.PORT}`);
      resolve();
    });
  });
}

export default app;
