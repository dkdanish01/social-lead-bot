import { getAlertConfigStatus, type AlertConfigStatus } from "@/lib/alerts";
import { isAuthConfigured } from "@/lib/auth";
import { isLinkedInConfigured } from "@/lib/linkedin-api";
import { isDryRun } from "@/lib/meta-api";
import { isWhatsAppCloudConfigured } from "@/lib/whatsapp-cloud";

export interface RuntimeEnvStatus {
  mongoConfigured: boolean;
  metaVerifyTokenConfigured: boolean;
  metaAppSecretConfigured: boolean;
  metaAccessTokenConfigured: boolean;
  igAccountConfigured: boolean;
  whatsappCloudConfigured: boolean;
  whatsappAutoReplyEnabled: boolean;
  linkedinConfigured: boolean;
  geminiConfigured: boolean;
  cronSecretConfigured: boolean;
  graphBaseUrl: string;
  graphApiVersion: string | null;
  dryRun: boolean;
  allowUnsignedWebhooks: boolean;
  authConfigured: boolean;
  alerts: AlertConfigStatus;
}

/**
 * Returns non-secret boolean status flags for the dashboard settings view.
 * Never exposes actual secrets, tokens, passwords, or connection strings.
 */
export function getRuntimeEnvStatus(): RuntimeEnvStatus {
  return {
    mongoConfigured: Boolean(process.env.MONGODB_URI?.trim()),
    metaVerifyTokenConfigured: Boolean(process.env.META_VERIFY_TOKEN?.trim()),
    metaAppSecretConfigured: Boolean(process.env.META_APP_SECRET?.trim()),
    metaAccessTokenConfigured: Boolean(process.env.META_ACCESS_TOKEN?.trim()),
    igAccountConfigured: Boolean(process.env.IG_ACCOUNT_ID?.trim()),
    whatsappCloudConfigured: isWhatsAppCloudConfigured(),
    whatsappAutoReplyEnabled: process.env.WHATSAPP_AUTO_REPLY_ENABLED === "true",
    linkedinConfigured: isLinkedInConfigured(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    cronSecretConfigured: Boolean(process.env.CRON_SECRET?.trim()),
    graphBaseUrl:
      process.env.META_GRAPH_BASE_URL?.trim() || "https://graph.instagram.com",
    graphApiVersion: process.env.META_GRAPH_API_VERSION?.trim() || null,
    dryRun: isDryRun(),
    allowUnsignedWebhooks: process.env.ALLOW_UNSIGNED_WEBHOOKS === "true",
    authConfigured: isAuthConfigured(),
    alerts: getAlertConfigStatus(),
  };
}
