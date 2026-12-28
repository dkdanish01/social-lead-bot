import { sendHotLeadAlert } from "@/lib/alerts";
import {
  ensureMultiClientReady,
  resolveClientByFacebookPage,
  resolveClientByIgAccount,
  type ClientLean,
} from "@/lib/clients";
import { connectToDatabase } from "@/lib/mongodb";
import {
  sendFacebookCommentReply,
  sendFacebookPrivateReply,
  sendInstagramPrivateReply,
  sendInstagramPublicCommentReply,
} from "@/lib/meta-api";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import AutomationRule from "@/models/AutomationRule";
import Client from "@/models/Client";
import Lead from "@/models/Lead";
import WebhookEvent from "@/models/WebhookEvent";

export type EventOutcomeStatus =
  | "processed"
  | "ignored"
  | "duplicate"
  | "opted_out"
  | "failed";

export interface ProcessedCommentResult {
  commentId: string | null;
  channel?: "instagram" | "facebook";
  clientId?: string;
  clientName?: string;
  status: EventOutcomeStatus;
  reason?: string;
  matchedKeyword?: string;
  dryRun?: boolean;
  error?: string;
}

export interface WebhookProcessSummary {
  total: number;
  processed: number;
  ignored: number;
  duplicate: number;
  optedOut: number;
  failed: number;
}

export interface WebhookProcessResult {
  results: ProcessedCommentResult[];
  summary: WebhookProcessSummary;
}

interface ParsedCommentEvent {
  channel: "instagram" | "facebook";
  entryId?: string;
  commentId?: string;
  text?: string;
  fromId?: string;
  username?: string;
}

interface ActiveRuleLean {
  keyword: string;
  replyMessage: string;
  publicReplyText?: string;
  whatsappNumber: string;
  whatsappPrefillText: string;
}

const STOP_KEYWORD_REGEX = /\bSTOP\b/i;
const SUMMARY_TEXT_LIMIT = 80;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesWholeWordKeyword(text: string, keyword: string): boolean {
  const escaped = escapeRegex(keyword.trim());
  if (!escaped) {
    return false;
  }
  const pattern = new RegExp(`(?:^|[^\\p{L}\\p{N}_])${escaped}(?:$|[^\\p{L}\\p{N}_])`, "iu");
  return pattern.test(text);
}

function isDuplicateKeyError(error: unknown): boolean {
  if (!isRecord(error)) {
    return false;
  }
  if (error.code === 11000) {
    return true;
  }
  return isRecord(error.cause) && error.cause.code === 11000;
}

function buildCompactSummary(
  event: ParsedCommentEvent,
  clientName: string,
  note: string
): string {
  const snippet = (event.text ?? "").replace(/\s+/g, " ").slice(0, SUMMARY_TEXT_LIMIT);
  const actor = event.username ? `@${event.username}` : event.fromId ?? "unknown";
  return `[${clientName}] ${note} | from=${actor} | text="${snippet}"`;
}

/**
 * Defensively parses Instagram (`object: "instagram"`, `field: "comments"`)
 * and Facebook Page (`object: "page"`, `field: "feed"`, `item: "comment"`, `verb: "add"`).
 */
export function parseMetaCommentEvents(payload: unknown): ParsedCommentEvent[] {
  if (!isRecord(payload) || !Array.isArray(payload.entry)) {
    return [];
  }

  const objType = typeof payload.object === "string" ? payload.object : "instagram";
  if (objType !== "instagram" && objType !== "page") {
    return [];
  }

  const events: ParsedCommentEvent[] = [];

  for (const rawEntry of payload.entry) {
    if (!isRecord(rawEntry) || !Array.isArray(rawEntry.changes)) {
      continue;
    }

    const entryId = readNonEmptyString(rawEntry.id);

    for (const rawChange of rawEntry.changes) {
      if (!isRecord(rawChange)) continue;

      if (objType === "instagram" && rawChange.field === "comments") {
        const value = isRecord(rawChange.value) ? rawChange.value : undefined;
        const from = value && isRecord(value.from) ? value.from : undefined;

        events.push({
          channel: "instagram",
          entryId,
          commentId: value ? readNonEmptyString(value.id) : undefined,
          text: value ? readNonEmptyString(value.text) : undefined,
          fromId: from ? readNonEmptyString(from.id) : undefined,
          username: from ? readNonEmptyString(from.username) : undefined,
        });
      }

      if (objType === "page" && rawChange.field === "feed") {
        const value = isRecord(rawChange.value) ? rawChange.value : undefined;
        if (!value || value.item !== "comment" || value.verb !== "add") {
          continue;
        }
        const from = isRecord(value.from) ? value.from : undefined;

        events.push({
          channel: "facebook",
          entryId,
          commentId: readNonEmptyString(value.comment_id),
          text: readNonEmptyString(value.message),
          fromId: from ? readNonEmptyString(from.id) : undefined,
          username: from ? readNonEmptyString(from.name) : undefined,
        });
      }
    }
  }

  return events;
}

/**
 * Backwards-compatible export for Instagram-only callers.
 */
export function parseInstagramCommentEvents(payload: unknown): ParsedCommentEvent[] {
  return parseMetaCommentEvents(payload).filter((e) => e.channel === "instagram");
}

function summarizeResults(results: ProcessedCommentResult[]): WebhookProcessSummary {
  const summary: WebhookProcessSummary = {
    total: results.length,
    processed: 0,
    ignored: 0,
    duplicate: 0,
    optedOut: 0,
    failed: 0,
  };

  for (const result of results) {
    if (result.status === "processed") summary.processed += 1;
    else if (result.status === "ignored") summary.ignored += 1;
    else if (result.status === "duplicate") summary.duplicate += 1;
    else if (result.status === "opted_out") summary.optedOut += 1;
    else if (result.status === "failed") summary.failed += 1;
  }

  return summary;
}

async function processSingleComment(
  event: ParsedCommentEvent,
  client: ClientLean,
  envIgAccountId: string | undefined
): Promise<ProcessedCommentResult> {
  const clientIdStr = String(client._id);
  const isFacebook = event.channel === "facebook";
  const leadSource = isFacebook ? "facebook_comment" : "instagram_comment";
  const eventType = isFacebook ? "facebook_comment" : "instagram_comment";

  if (!event.commentId || !event.text) {
    return {
      commentId: event.commentId ?? null,
      channel: event.channel,
      clientId: clientIdStr,
      clientName: client.name,
      status: "ignored",
      reason: "missing_comment_id_or_text",
    };
  }

  const commentId = event.commentId;
  const commentText = event.text;

  // Guard against self-comments on both Instagram and Facebook Pages.
  const selfAccountId = isFacebook
    ? client.facebookPageId?.trim() || event.entryId
    : client.igAccountId?.trim() || envIgAccountId;

  if (
    event.fromId &&
    (event.fromId === selfAccountId ||
      (!isFacebook && envIgAccountId && event.fromId === envIgAccountId))
  ) {
    return {
      commentId,
      channel: event.channel,
      clientId: clientIdStr,
      clientName: client.name,
      status: "ignored",
      reason: "self_comment",
    };
  }

  try {
    await WebhookEvent.create({
      clientId: client._id,
      channel: event.channel,
      eventId: commentId,
      eventType,
      status: "processing",
      rawSummary: buildCompactSummary(event, client.name, "received"),
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return {
        commentId,
        channel: event.channel,
        clientId: clientIdStr,
        clientName: client.name,
        status: "duplicate",
        reason: "duplicate_event",
      };
    }
    throw error;
  }

  try {
    // Opt-out handling: standalone STOP marks Lead as opted_out and skips replies.
    if (STOP_KEYWORD_REGEX.test(commentText)) {
      if (event.fromId) {
        await Lead.findOneAndUpdate(
          { clientId: client._id, igUserId: event.fromId },
          {
            $set: {
              clientId: client._id,
              ...(event.username
                ? isFacebook
                  ? { fullName: event.username }
                  : { username: event.username }
                : {}),
              lastCommentText: commentText,
              source: leadSource,
              status: "opted_out",
            },
            $unset: { errorMessage: "" },
          },
          { upsert: true }
        );
      }

      await WebhookEvent.updateOne(
        { eventId: commentId },
        {
          $set: {
            status: "processed",
            rawSummary: buildCompactSummary(event, client.name, "opted_out"),
          },
        }
      );

      return {
        commentId,
        channel: event.channel,
        clientId: clientIdStr,
        clientName: client.name,
        status: "opted_out",
        reason: "stop_keyword_received",
      };
    }

    if (!event.fromId) {
      await WebhookEvent.updateOne(
        { eventId: commentId },
        {
          $set: {
            status: "ignored",
            rawSummary: buildCompactSummary(event, client.name, "missing_sender_id"),
          },
        }
      );

      return {
        commentId,
        channel: event.channel,
        clientId: clientIdStr,
        clientName: client.name,
        status: "ignored",
        reason: "missing_sender_id",
      };
    }

    const fromId = event.fromId;

    const existingLead = await Lead.findOne({
      clientId: client._id,
      igUserId: fromId,
    })
      .select("status")
      .lean<{ status: string } | null>();

    if (existingLead?.status === "opted_out") {
      await Lead.updateOne(
        { clientId: client._id, igUserId: fromId },
        { $set: { lastCommentText: commentText } }
      );

      await WebhookEvent.updateOne(
        { eventId: commentId },
        {
          $set: {
            status: "ignored",
            rawSummary: buildCompactSummary(event, client.name, "lead_opted_out"),
          },
        }
      );

      return {
        commentId,
        channel: event.channel,
        clientId: clientIdStr,
        clientName: client.name,
        status: "ignored",
        reason: "lead_opted_out",
      };
    }

    const activeRules = await AutomationRule.find({
      clientId: client._id,
      isActive: true,
    })
      .select("keyword replyMessage publicReplyText whatsappNumber whatsappPrefillText")
      .lean<ActiveRuleLean[]>();

    activeRules.sort((a, b) => b.keyword.length - a.keyword.length);

    const matchedRule = activeRules.find((rule) =>
      matchesWholeWordKeyword(commentText, rule.keyword)
    );

    if (!matchedRule) {
      await WebhookEvent.updateOne(
        { eventId: commentId },
        {
          $set: {
            status: "ignored",
            rawSummary: buildCompactSummary(event, client.name, "no_keyword_match"),
          },
        }
      );

      return {
        commentId,
        channel: event.channel,
        clientId: clientIdStr,
        clientName: client.name,
        status: "ignored",
        reason: "no_keyword_match",
      };
    }

    const whatsappLink = buildWhatsAppLink(
      matchedRule.whatsappNumber,
      matchedRule.whatsappPrefillText
    );
    const dmMessage = `${matchedRule.replyMessage.trim()}\n\n${whatsappLink}`;

    await Lead.findOneAndUpdate(
      { clientId: client._id, igUserId: fromId },
      {
        $set: {
          clientId: client._id,
          ...(event.username
            ? isFacebook
              ? { fullName: event.username }
              : { username: event.username }
            : {}),
          lastCommentText: commentText,
          matchedKeyword: matchedRule.keyword,
          source: leadSource,
          status: "new",
          whatsappLink,
        },
        $unset: { errorMessage: "" },
      },
      { upsert: true }
    );

    const dmResult = isFacebook
      ? await sendFacebookPrivateReply({
          pageId: client.facebookPageId || event.entryId,
          commentId,
          message: dmMessage,
        })
      : await sendInstagramPrivateReply({
          commentId,
          message: dmMessage,
          igAccountId: client.igAccountId?.trim() || event.entryId || envIgAccountId,
        });

    if (!dmResult.ok) {
      const errorMessage = dmResult.error ?? "Failed to send private reply";

      await Lead.updateOne(
        { clientId: client._id, igUserId: fromId },
        { $set: { status: "failed", errorMessage } }
      );

      await WebhookEvent.updateOne(
        { eventId: commentId },
        {
          $set: {
            status: "failed",
            rawSummary: buildCompactSummary(
              event,
              client.name,
              `dm_failed(${matchedRule.keyword})`
            ),
            errorMessage,
          },
        }
      );

      return {
        commentId,
        channel: event.channel,
        clientId: clientIdStr,
        clientName: client.name,
        status: "failed",
        matchedKeyword: matchedRule.keyword,
        dryRun: dmResult.dryRun,
        error: errorMessage,
      };
    }

    let publicReplyWarning: string | undefined;
    const publicReplyText = matchedRule.publicReplyText?.trim();
    if (publicReplyText) {
      const publicResult = isFacebook
        ? await sendFacebookCommentReply({ commentId, message: publicReplyText })
        : await sendInstagramPublicCommentReply({ commentId, message: publicReplyText });

      if (!publicResult.ok) {
        publicReplyWarning = `Public comment reply failed: ${
          publicResult.error ?? "unknown error"
        }`;
      }
    }

    await Lead.updateOne(
      { clientId: client._id, igUserId: fromId },
      {
        $set: {
          status: "replied",
          whatsappLink,
          repliedAt: new Date(),
          ...(publicReplyWarning ? { errorMessage: publicReplyWarning } : {}),
        },
        ...(publicReplyWarning ? {} : { $unset: { errorMessage: "" } }),
      }
    );

    await WebhookEvent.updateOne(
      { eventId: commentId },
      {
        $set: {
          status: "processed",
          rawSummary: buildCompactSummary(
            event,
            client.name,
            dmResult.dryRun
              ? `replied_dry_run(${matchedRule.keyword})`
              : `replied(${matchedRule.keyword})`
          ),
          ...(publicReplyWarning ? { errorMessage: publicReplyWarning } : {}),
        },
      }
    );

    await sendHotLeadAlert({
      commentId,
      igUserId: fromId,
      username: event.username,
      clientName: client.name,
      source: isFacebook ? "Facebook Comment" : "Instagram Comment",
      matchedKeyword: matchedRule.keyword,
      commentText,
      whatsappLink,
      telegramChatIdOverride: client.alertTelegramChatId,
    }).catch((err: unknown) => {
      const message = err instanceof Error ? err.message : "Alert dispatch error";
      console.error("[Alert] Non-fatal dispatch error:", message);
    });

    return {
      commentId,
      channel: event.channel,
      clientId: clientIdStr,
      clientName: client.name,
      status: "processed",
      matchedKeyword: matchedRule.keyword,
      dryRun: dmResult.dryRun,
      ...(publicReplyWarning ? { reason: publicReplyWarning } : {}),
    };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unexpected webhook processing error";

    await WebhookEvent.updateOne(
      { eventId: commentId },
      {
        $set: {
          status: "failed",
          rawSummary: buildCompactSummary(event, client.name, "exception"),
          errorMessage,
        },
      }
    ).catch(() => undefined);

    return {
      commentId,
      channel: event.channel,
      clientId: clientIdStr,
      clientName: client.name,
      status: "failed",
      error: errorMessage,
    };
  }
}

export interface ProcessWebhookOptions {
  overrideClientId?: string;
}

/**
 * Main entry point for incoming Meta Instagram & Facebook Page webhook payloads.
 */
export async function processMetaWebhook(
  payload: unknown,
  options?: ProcessWebhookOptions
): Promise<WebhookProcessResult> {
  const commentEvents = parseMetaCommentEvents(payload);

  if (commentEvents.length === 0) {
    return {
      results: [],
      summary: summarizeResults([]),
    };
  }

  await connectToDatabase();

  let forcedClient: ClientLean | null = null;
  if (options?.overrideClientId) {
    await ensureMultiClientReady();
    forcedClient = await Client.findById(options.overrideClientId).lean<ClientLean | null>();
  }

  const envIgAccountId = process.env.IG_ACCOUNT_ID?.trim() || undefined;
  const results: ProcessedCommentResult[] = [];

  for (const event of commentEvents) {
    const client =
      forcedClient ??
      (event.channel === "facebook"
        ? await resolveClientByFacebookPage(event.entryId)
        : await resolveClientByIgAccount(event.entryId));

    const outcome = await processSingleComment(event, client, envIgAccountId);
    results.push(outcome);
  }

  return {
    results,
    summary: summarizeResults(results),
  };
}
