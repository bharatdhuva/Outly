import { Request } from "express";

/**
 * Extracts and normalizes the client IP address from Express request headers/socket.
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  let raw = "";
  if (typeof forwarded === "string" && forwarded.trim()) {
    raw = forwarded.split(",")[0].trim();
  } else if (Array.isArray(forwarded) && forwarded.length > 0) {
    raw = String(forwarded[0]).split(",")[0].trim();
  } else {
    const realIp = req.headers["x-real-ip"];
    if (typeof realIp === "string" && realIp.trim()) {
      raw = realIp.trim();
    } else {
      raw = req.ip || req.socket?.remoteAddress || "unknown";
    }
  }

  if (!raw) return "unknown";
  // Normalize IPv6-mapped IPv4 addresses (e.g. ::ffff:127.0.0.1 -> 127.0.0.1)
  if (raw.startsWith("::ffff:")) {
    return raw.slice(7);
  }
  return raw;
}
