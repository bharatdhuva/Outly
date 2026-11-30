import { Request } from "express";
import { AuditLog } from "../db/models.js";
import { getClientIp } from "./ip.js";

export interface AuditInput {
  req?: Request;
  userId?: string;
  userEmail?: string;
  userName?: string;
  isDemo?: boolean;
  category: "auth" | "ats" | "resume" | "job_search" | "tracker" | "coldmail";
  action: string;
  summary: string;
  cloudinaryUrl?: string | null;
  details?: Record<string, any>;
}

/**
 * Permanently records a user action in `auditlogs` (never deleted by demo TTL).
 * Never throws so it cannot disrupt primary request flow.
 */
export function logAudit(input: AuditInput): void {
  const reqUser = (input.req as any)?.user;
  const userId = input.userId || reqUser?.id;
  const userEmail = input.userEmail || reqUser?.email || "";
  const userName = input.userName || reqUser?.fullName || "";
  const isDemo = input.isDemo !== undefined ? input.isDemo : Boolean(reqUser?.isDemo);
  const ip = input.req ? getClientIp(input.req) : "";

  AuditLog.create({
    ...(userId ? { userId } : {}),
    userEmail,
    userName,
    isDemo,
    ip,
    category: input.category,
    action: input.action,
    summary: input.summary,
    cloudinaryUrl: input.cloudinaryUrl || "",
    ...(input.details ? { details: input.details } : {}),
  }).catch((err) => {
    console.error("AuditLog write warning:", err);
  });
}
