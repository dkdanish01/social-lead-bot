import { connectToDatabase } from "@/lib/mongodb";
import {
  sendInstagramPrivateReply,
  sendInstagramPublicCommentReply,
} from "@/lib/meta-api";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import AutomationRule from "@/models/AutomationRule";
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
  return error.code === 11000;
}

function buildCompactSummary(event: ParsedCommentEvent, note: string): string {
  const snippet = (event.text ?? "").replace(/\s+/g, " ").slice(0, SUMMARY_TEXT_LIMIT);
  const actor = event.username ? `@${event.username}` : event.fromId ?? "unknown";
  return `${note} | from=${actor} | text="${snippet}"`;
}

/**
 * Defensively parses Instagram `entry[].changes[]` entries where `field === "comments"`.
 */
export function parseInstagramCommentEvents(payload: unknown): ParsedCommentEvent[] {
  if (!isRecord(payload)) {
    return [];
  }

  if (typeof payload.object === "string" && payload.object !== "instagram") {
    return [];
  }

  if (!Array.isArray(payload.entry)) {
    return [];
  }

  const events: ParsedCommentEvent[] = [];

  for (const rawEntry of payload.entry) {
    if (!isRecord(rawEntry) || !Array.isArray(rawEntry.changes)) {
      continue;
    }

    const entryId = readNonEmptyString(rawEntry.id);

    for (const rawChange of rawEntry.changes) {
      if (!isRecord(rawChange) || rawChange.field !== "comments") {
        continue;
      }

      const value = isRecord(rawChange.value) ? rawChange.value : undefined;
      const from = value && isRecord(value.from) ? value.from : undefined;

      events.push({
        entryId,
        commentId: value ? readNonEmptyString(value.id) : undefined,
        text: value ? readNonEmptyString(value.text) : undefined,
        fromId: from ? readNonEmptyString(from.id) : undefined,
        username: from ? readNonEmptyString(from.username) : undefined,
      });
    }
  }

  return events;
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
  igAccountId: string | undefined,
  activeRules: ActiveRuleLean[]
): Promise<ProcessedCommentResult> {
  if (!event.commentId || !event.text) {
    return {
      commentId: event.commentId ?? null,
      status: "ignored",
      reason: "missing_comment_id_or_text",
    };
  }

  const commentId = event.commentId;
  const commentText = event.text;

  if (igAccountId && event.fromId === igAccountId) {
    return {
      commentId,
      status: "ignored",
      reason: "self_comment",
    };
  }

  try {
    await WebhookEvent.create({
      eventId: commentId,
      eventType: "instagram_comment",
      status: "processing",
      rawSummary: buildCompactSummary(event, "received"),
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return {
        commentId,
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
          { igUserId: event.fromId },
          {
            $set: {
              ...(event.username ? { username: event.username } : {}),
              lastCommentText: commentText,
              source: "instagram_comment",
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
            rawSummary: buildCompactSummary(event, "opted_out"),
          },
        }
      );

      return {
        commentId,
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
            rawSummary: buildCompactSummary(event, "missing_sender_id"),
          },
        }
      );

      return {
        commentId,
        status: "ignored",
        reason: "missing_sender_id",
      };
    }

    const fromId = event.fromId;

    // Respect prior opt-out before matching promotional rules.
    const existingLead = await Lead.findOne({ igUserId: fromId })
      .select("status")
      .lean<{ status: string } | null>();

    if (existingLead?.status === "opted_out") {
      await Lead.updateOne(
        { igUserId: fromId },
        {
          $set: {
            ...(event.username ? { username: event.username } : {}),
            lastCommentText: commentText,
          },
        }
      );

      await WebhookEvent.updateOne(
        { eventId: commentId },
        {
          $set: {
            status: "ignored",
            rawSummary: buildCompactSummary(event, "lead_opted_out"),
          },
        }
      );

      return {
        commentId,
        status: "ignored",
        reason: "lead_opted_out",
      };
    }

    const matchedRule = activeRules.find((rule) =>
      matchesWholeWordKeyword(commentText, rule.keyword)
    );

    if (!matchedRule) {
      await WebhookEvent.updateOne(
        { eventId: commentId },
        {
          $set: {
            status: "ignored",
            rawSummary: buildCompactSummary(event, "no_keyword_match"),
          },
        }
      );

      return {
        commentId,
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
      { igUserId: fromId },
      {
        $set: {
          ...(event.username ? { username: event.username } : {}),
          lastCommentText: commentText,
          matchedKeyword: matchedRule.keyword,
          source: "instagram_comment",
          status: "new",
          whatsappLink,
        },
        $unset: { errorMessage: "" },
      },
      { upsert: true }
    );

    const targetAccountId = igAccountId || event.entryId;
    const dmResult = await sendInstagramPrivateReply({
      commentId,
      message: dmMessage,
      igAccountId: targetAccountId,
    });

    if (!dmResult.ok) {
      const errorMessage = dmResult.error ?? "Failed to send Instagram Private Reply";

      await Lead.updateOne(
        { igUserId: fromId },
        { $set: { status: "failed", errorMessage } }
      );

      await WebhookEvent.updateOne(
        { eventId: commentId },
        {
          $set: {
            status: "failed",
            rawSummary: buildCompactSummary(
              event,
              `dm_failed(${matchedRule.keyword})`
            ),
            errorMessage,
          },
        }
      );

      return {
        commentId,
        status: "failed",
        matchedKeyword: matchedRule.keyword,
        dryRun: dmResult.dryRun,
        error: errorMessage,
      };
    }

    let publicReplyWarning: string | undefined;
    const publicReplyText = matchedRule.publicReplyText?.trim();
    if (publicReplyText) {
      const publicResult = await sendInstagramPublicCommentReply({
        commentId,
        message: publicReplyText,
      });

      if (!publicResult.ok) {
        publicReplyWarning = `Public comment reply failed: ${
          publicResult.error ?? "unknown error"
        }`;
      }
    }

    await Lead.updateOne(
      { igUserId: fromId },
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
            dmResult.dryRun
              ? `replied_dry_run(${matchedRule.keyword})`
              : `replied(${matchedRule.keyword})`
          ),
          ...(publicReplyWarning ? { errorMessage: publicReplyWarning } : {}),
        },
      }
    );

    return {
      commentId,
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
          rawSummary: buildCompactSummary(event, "exception"),
          errorMessage,
        },
      }
    ).catch(() => undefined);

    return {
      commentId,
      status: "failed",
      error: errorMessage,
    };
  }
}

/**
 * Main entry point for incoming Meta Instagram webhook payloads.
 */
export async function processMetaWebhook(
  payload: unknown
): Promise<WebhookProcessResult> {
  const commentEvents = parseInstagramCommentEvents(payload);

  if (commentEvents.length === 0) {
    return {
      results: [],
      summary: summarizeResults([]),
    };
  }

  await connectToDatabase();

  const igAccountId = process.env.IG_ACCOUNT_ID?.trim() || undefined;
  const activeRules = await AutomationRule.find({ isActive: true })
    .select("keyword replyMessage publicReplyText whatsappNumber whatsappPrefillText")
    .lean<ActiveRuleLean[]>();

  // Match longer (more specific) keywords before shorter ones.
  activeRules.sort((a, b) => b.keyword.length - a.keyword.length);

  const results: ProcessedCommentResult[] = [];
  for (const event of commentEvents) {
    const outcome = await processSingleComment(event, igAccountId, activeRules);
    results.push(outcome);
  }

  return {
    results,
    summary: summarizeResults(results),
  };
}
