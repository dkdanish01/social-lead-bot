import { isDryRun } from "@/lib/meta-api";

export interface WhatsAppCloudResult {
  ok: boolean;
  dryRun: boolean;
  endpoint: string;
  messageId?: string;
  error?: string;
}

const DEFAULT_FB_GRAPH_BASE = "https://graph.facebook.com";
const REQUEST_TIMEOUT_MS = 10_000;

export function isWhatsAppCloudConfigured(): boolean {
  return Boolean(
    process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() &&
      process.env.WHATSAPP_ACCESS_TOKEN?.trim()
  );
}

function buildWhatsAppEndpoint(phoneNumberId: string): string {
  const version = (process.env.META_GRAPH_API_VERSION?.trim() || "").replace(
    /^\/+|\/+$/g,
    ""
  );
  const path = `${encodeURIComponent(phoneNumberId)}/messages`;
  return version
    ? `${DEFAULT_FB_GRAPH_BASE}/${version}/${path}`
    : `${DEFAULT_FB_GRAPH_BASE}/${path}`;
}

/**
 * Sends a text message through the official WhatsApp Business Cloud API.
 * Respects DRY_RUN=true so local tests never make external HTTP calls.
 */
export async function sendWhatsAppCloudText(input: {
  to: string;
  message: string;
  phoneNumberId?: string;
  accessToken?: string;
}): Promise<WhatsAppCloudResult> {
  const phoneNumberId =
    input.phoneNumberId?.trim() ||
    process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ||
    "dry-run-phone-id";
  const endpoint = buildWhatsAppEndpoint(phoneNumberId);
  const payload = {
    messaging_product: "whatsapp",
    to: input.to.replace(/\D/g, ""),
    type: "text",
    text: { body: input.message },
  };

  if (isDryRun()) {
    console.info(`[DRY_RUN] WhatsApp Cloud API -> POST ${endpoint}`, JSON.stringify(payload));
    return {
      ok: true,
      dryRun: true,
      endpoint,
      messageId: `dry-run-wa-${Date.now()}`,
    };
  }

  const accessToken =
    input.accessToken?.trim() || process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!accessToken || phoneNumberId === "dry-run-phone-id") {
    return {
      ok: false,
      dryRun: false,
      endpoint,
      error: "Missing WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN",
    };
  }

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      return {
        ok: false,
        dryRun: false,
        endpoint,
        error: `WhatsApp Cloud API returned HTTP ${response.status}`,
      };
    }

    const data: unknown = await response.json().catch(() => null);
    let messageId: string | undefined;
    if (data && typeof data === "object" && "messages" in data) {
      const messages = (data as { messages?: unknown }).messages;
      if (Array.isArray(messages) && messages[0] && typeof messages[0] === "object") {
        const id = (messages[0] as { id?: unknown }).id;
        if (typeof id === "string") messageId = id;
      }
    }

    return { ok: true, dryRun: false, endpoint, messageId };
  } catch (error) {
    const message = error instanceof Error ? error.message : "WhatsApp Cloud API error";
    return { ok: false, dryRun: false, endpoint, error: message };
  }
}
