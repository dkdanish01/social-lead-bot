import { isDryRun } from "@/lib/meta-api";

export interface HotLeadAlertPayload {
  commentId: string;
  igUserId: string;
  username?: string;
  clientName?: string;
  source?: string;
  matchedKeyword: string;
  commentText: string;
  whatsappLink: string;
  telegramChatIdOverride?: string;
  isTest?: boolean;
}

export interface AlertChannelResult {
  channel: "telegram" | "webhook";
  ok: boolean;
  dryRun: boolean;
  error?: string;
}

export interface AlertSendResult {
  ok: boolean;
  dryRun: boolean;
  skipped: boolean;
  channels: AlertChannelResult[];
}

export interface AlertConfigStatus {
  telegramConfigured: boolean;
  webhookConfigured: boolean;
  anyConfigured: boolean;
}

const ALERT_TIMEOUT_MS = 8_000;

export function getAlertConfigStatus(): AlertConfigStatus {
  const telegramConfigured = Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim() && process.env.TELEGRAM_CHAT_ID?.trim()
  );
  const webhookConfigured = Boolean(process.env.ALERT_WEBHOOK_URL?.trim());

  return {
    telegramConfigured,
    webhookConfigured,
    anyConfigured: telegramConfigured || webhookConfigured,
  };
}

function formatAlertText(payload: HotLeadAlertPayload): string {
  const heading = payload.isTest
    ? "[TEST] Social Lead Bot — Alert Check"
    : "🔥 New Hot Lead";
  const handle = payload.username ? `@${payload.username}` : payload.igUserId;

  const lines = [heading];
  if (payload.clientName) lines.push(`Client: ${payload.clientName}`);
  if (payload.source) lines.push(`Source: ${payload.source}`);
  lines.push(`Lead: ${handle}`);
  if (payload.matchedKeyword) lines.push(`Keyword: ${payload.matchedKeyword}`);
  lines.push(`Message: "${payload.commentText.slice(0, 180)}"`);
  lines.push(`WhatsApp: ${payload.whatsappLink}`);
  return lines.join("\n");
}

async function sendTelegramAlert(
  text: string,
  chatIdOverride?: string
): Promise<AlertChannelResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = chatIdOverride?.trim() || process.env.TELEGRAM_CHAT_ID?.trim();

  if (!token || !chatId) {
    return {
      channel: "telegram",
      ok: false,
      dryRun: false,
      error: "Telegram credentials missing",
    };
  }

  if (isDryRun()) {
    console.info("[DRY_RUN] Telegram hot-lead alert ->", { chatId, text });
    return { channel: "telegram", ok: true, dryRun: true };
  }

  try {
    const endpoint = `https://api.telegram.org/bot${token}/sendMessage`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(ALERT_TIMEOUT_MS),
    });

    if (!response.ok) {
      return {
        channel: "telegram",
        ok: false,
        dryRun: false,
        error: `Telegram API returned HTTP ${response.status}`,
      };
    }

    return { channel: "telegram", ok: true, dryRun: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Telegram alert failed";
    return { channel: "telegram", ok: false, dryRun: false, error: message };
  }
}

async function sendWebhookAlert(
  webhookUrl: string,
  text: string,
  payload: HotLeadAlertPayload
): Promise<AlertChannelResult> {
  if (isDryRun()) {
    console.info("[DRY_RUN] Webhook hot-lead alert ->", { text, keyword: payload.matchedKeyword });
    return { channel: "webhook", ok: true, dryRun: true };
  }

  try {
    const isDiscord = webhookUrl.includes("discord.com/api/webhooks");
    const body = isDiscord
      ? { content: text }
      : {
          event: payload.isTest ? "hot_lead_test" : "hot_lead",
          text,
          lead: {
            commentId: payload.commentId,
            igUserId: payload.igUserId,
            username: payload.username ?? null,
            matchedKeyword: payload.matchedKeyword,
            commentText: payload.commentText,
            whatsappLink: payload.whatsappLink,
          },
          timestamp: new Date().toISOString(),
        };

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ALERT_TIMEOUT_MS),
    });

    if (!response.ok) {
      return {
        channel: "webhook",
        ok: false,
        dryRun: false,
        error: `Alert webhook returned HTTP ${response.status}`,
      };
    }

    return { channel: "webhook", ok: true, dryRun: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook alert failed";
    return { channel: "webhook", ok: false, dryRun: false, error: message };
  }
}

/**
 * Dispatches hot-lead notifications to configured channels (Telegram / Webhook).
 * Never throws so an alert outage cannot break Meta webhook acknowledgements.
 */
export async function sendHotLeadAlert(
  payload: HotLeadAlertPayload
): Promise<AlertSendResult> {
  const status = getAlertConfigStatus();
  const dryRun = isDryRun();
  const text = formatAlertText(payload);

  const effectiveTelegramConfigured = Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim() &&
      (payload.telegramChatIdOverride?.trim() || process.env.TELEGRAM_CHAT_ID?.trim())
  );

  if (!effectiveTelegramConfigured && !status.webhookConfigured) {
    if (dryRun) {
      console.info("[DRY_RUN] Hot-lead alert (no external channels configured) ->", text);
    }
    return {
      ok: true,
      dryRun,
      skipped: true,
      channels: [],
    };
  }

  const tasks: Promise<AlertChannelResult>[] = [];
  if (effectiveTelegramConfigured) {
    tasks.push(sendTelegramAlert(text, payload.telegramChatIdOverride));
  }

  const webhookUrl = process.env.ALERT_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    tasks.push(sendWebhookAlert(webhookUrl, text, payload));
  }

  const channels = await Promise.all(tasks);
  const ok = channels.every((channel) => channel.ok);

  return {
    ok,
    dryRun,
    skipped: false,
    channels,
  };
}
