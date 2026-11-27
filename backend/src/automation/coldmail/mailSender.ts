import { logger } from "../../lib/logger.js";
import { env } from "../../config/env.js";

export async function sendColdMail(companyId: string): Promise<boolean> {
  logger.info(`Sending cold mail to company ID: ${companyId}...`);
  const privateModule = await import("./mailSender.private.js");
  return privateModule.sendColdMail(companyId);
}

export function isGmailConfigured(): boolean {
  return !!(
    (process.env.BREVO_API_KEY || env.BREVO_API_KEY) ||
    (env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET && env.GMAIL_REFRESH_TOKEN)
  );
}

export async function sendFollowUpMail(companyId: string, subject: string, body: string): Promise<boolean> {
  logger.info(`Sending follow up mail to company ID: ${companyId}...`);
  const privateModule = await import("./mailSender.private.js");
  return privateModule.sendFollowUpMail(companyId, subject, body);
}

export async function sendWelcomeMail(toEmail: string, fullName?: string): Promise<boolean> {
  logger.info(`Sending welcome mail to: ${toEmail}...`);
  const privateModule = await import("./mailSender.private.js");
  return privateModule.sendWelcomeMail(toEmail, fullName);
}

export async function sendUpgradeMail(toEmail: string, fullName?: string): Promise<boolean> {
  logger.info(`Sending upgrade notification email to: ${toEmail}...`);
  const privateModule = await import("./mailSender.private.js");
  return privateModule.sendUpgradeMail(toEmail, fullName);
}

export async function createGmailDraft(companyId: string): Promise<boolean> {
  logger.info(`Creating draft for company ID: ${companyId}...`);
  const privateModule = await import("./mailSender.private.js");
  return privateModule.createGmailDraft(companyId);
}
