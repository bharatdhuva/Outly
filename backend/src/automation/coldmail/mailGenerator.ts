import { logger } from "../../lib/logger.js";
import { companyQueries } from "../../db/queries.js";
import { generateColdEmailChain } from "../../ai/coldMailChain.js";
import { User } from "../../db/models.js";
import { getEditableSettings } from "../../config/appSettings.js";

export interface GeneratedMail {
  subject: string;
  body: string;
  personalization_hook: string;
  variants?: any;
  followups?: any;
}

// Track in-flight generations to prevent concurrent duplicate generation runs.
const inProgressGenerations = new Map<string, Promise<GeneratedMail | null>>();

/**
 * Generates a draft with the selected AI provider using the company details and
 * any research already saved for that company. Research is deliberately kept
 * out of this synchronous request: crawling many external pages can outlast the
 * Vercel function timeout before the AI draft is even requested.
 *
 * For Gemini, runs the LangChain RAG pipeline (generateColdEmailChain) first and
 * falls back to mailGenerator.private.ts if needed.
 */
export async function generateMailForCompany(
  companyId: string,
  provider: "gemini" | "grok" | "openrouter" = "gemini",
  modelName: string = "gemini-2.0-flash",
): Promise<GeneratedMail | null> {
  if (inProgressGenerations.has(companyId)) {
    logger.info(`[MailGenerator] Generation already in progress for company ${companyId}; awaiting it.`);
    return inProgressGenerations.get(companyId)!;
  }

  const task = (async (): Promise<GeneratedMail | null> => {
    const company = await companyQueries.getById(companyId);
    if (!company) {
      logger.error(`[MailGenerator] Company ${companyId} was not found.`);
      return null;
    }

    // 1. Primary path for Gemini: LangChain + RAG (InMemoryVectorStore + text-embedding-004)
    if (provider === "gemini") {
      try {
        let userObj: any = null;
        let userSettings: any = null;
        const userId = (company as any).userId || (company as any).user_id;
        if (userId) {
          userObj = await User.findById(userId).catch(() => null);
          userSettings = await getEditableSettings(String(userId)).catch(() => null);
        }

        const senderName =
          company.sender_name?.trim() ||
          userSettings?.full_name?.trim() ||
          userObj?.fullName?.trim() ||
          "Applicant";
        const senderLocation =
          company.sender_location?.trim() ||
          (userSettings?.target_cities ? userSettings.target_cities.split(",")[0]?.trim() : "") ||
          "";
        const keySkills = company.key_skills || userSettings?.skills || "React, TypeScript, Node.js";
        const experienceLevel =
          company.experience_level || userSettings?.experience || userSettings?.target_roles || "Software Engineer";

        const ragResult = await generateColdEmailChain({
          companyId,
          companyName: company.company_name,
          targetRole: company.role || "Software Engineer",
          websiteUrl: company.website_url || undefined,
          targetPerson: company.target_person_name || undefined,
          targetPersonRole: company.target_person_role || undefined,
          keySkills,
          experienceLevel,
          senderName,
          senderLocation,
          personalizationHook: company.personalization_hook || undefined,
          scrapedContext: company.scraped_context || undefined,
          modelName,
        });

        if (ragResult?.subject && ragResult?.body) {
          const variantsPayload = {
            variants: [
              {
                id: "primary",
                variant_name: "Option 1: Recommended",
                subject: ragResult.subject,
                body: ragResult.body,
                angle: "RAG-grounded primary outreach",
              },
              ...(ragResult.variants || []),
            ],
          };

          await companyQueries.updateStatus(companyId, "mail_generated", {
            generated_subject: ragResult.subject,
            generated_mail: ragResult.body,
            personalization_hook: ragResult.personalization_hook,
            generated_variants_json: JSON.stringify(variantsPayload),
            error_message: null,
          });

          return {
            subject: ragResult.subject,
            body: ragResult.body,
            personalization_hook: ragResult.personalization_hook,
            variants: variantsPayload.variants,
          };
        }
      } catch (ragError: any) {
        logger.warn(
          `[MailGenerator] LangChain RAG chain failed for ${company.company_name}, falling back to direct provider: ${ragError?.message || ragError}`,
        );
      }
    }

    // 2. Fallback / non-Gemini providers (grok, openrouter)
    try {
      // This module calls the actual provider and stores only a validated AI result.
      const privateModule = await import("./mailGenerator.private.js");
      const result = await privateModule.generateMailForCompany(companyId, provider, modelName);
      if (result?.subject && result?.body) return result;
    } catch (error: any) {
      logger.error(`[MailGenerator] AI draft generation failed for ${company.company_name}: ${error?.message || error}`);
      await companyQueries.updateStatus(companyId, "scraped", {
        error_message: error?.message || "AI draft generation failed. Check the provider key, quota, and function logs.",
      });
    }

    const latestCompany = await companyQueries.getById(companyId);
    const errorMessage = latestCompany?.error_message || "AI did not return an email draft. Check the provider key and quota, then retry.";
    await companyQueries.updateStatus(companyId, "scraped", { error_message: errorMessage });
    logger.error(`[MailGenerator] No AI draft was generated for ${companyId}: ${errorMessage}`);
    return null;
  })();

  inProgressGenerations.set(companyId, task);
  try {
    return await task;
  } finally {
    inProgressGenerations.delete(companyId);
  }
}
