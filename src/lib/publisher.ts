import { sendHotLeadAlert } from "@/lib/alerts";
import { isLinkedInConfigured, publishLinkedInPost } from "@/lib/linkedin-api";
import { isDryRun } from "@/lib/meta-api";
import Client from "@/models/Client";
import ContentItem from "@/models/ContentItem";

export interface SchedulerRunResult {
  checked: number;
  published: number;
  failed: number;
  dryRun: boolean;
  items: Array<{
    id: string;
    title: string;
    status: "published" | "failed";
    note: string;
  }>;
}

/**
 * Processes due scheduled ContentItem posts.
 * In DRY_RUN mode (or for Reel scripts / items without a hosted mediaUrl), sends a
 * ready-to-post Telegram/Webhook alert so the agency can publish cleanly in seconds.
 */
export async function runScheduledContentPublisher(): Promise<SchedulerRunResult> {
  const dryRun = isDryRun();
  const now = new Date();

  const dueItems = await ContentItem.find({
    status: "scheduled",
    scheduledAt: { $lte: now },
  })
    .sort({ scheduledAt: 1 })
    .limit(20);

  const items: SchedulerRunResult["items"] = [];
  let published = 0;
  let failed = 0;

  for (const item of dueItems) {
    try {
      const client = await Client.findById(item.clientId)
        .select("name whatsappNumber alertTelegramChatId")
        .lean();

      const clientName = client?.name ?? "Client";
      const platformsLabel = item.platforms.join(", ");
      const summary = [
        `Scheduled ${item.type.replace("_", " ")} ready for ${platformsLabel}`,
        item.keywordTrigger ? `Keyword: ${item.keywordTrigger}` : "",
        item.captions.instagram ? `\n${item.captions.instagram.slice(0, 180)}` : "",
      ]
        .filter(Boolean)
        .join(" | ");

      if (dryRun) {
        console.info(
          `[DRY_RUN] Scheduled publish -> [${clientName}] "${item.title}" (${platformsLabel})`
        );
      }

      const publishNotes: string[] = [];

      // Auto-publish LinkedIn text post when enabled and configured.
      if (
        item.platforms.includes("linkedin") &&
        item.captions.linkedin?.trim() &&
        (dryRun || isLinkedInConfigured())
      ) {
        const liResult = await publishLinkedInPost({
          text: item.captions.linkedin.trim(),
        });
        publishNotes.push(
          liResult.ok
            ? liResult.dryRun
              ? "LinkedIn: DRY_RUN OK"
              : "LinkedIn: published"
            : `LinkedIn error: ${liResult.error ?? "failed"}`
        );
      }

      // Send ready-to-post reminder alert (respects DRY_RUN internally).
      await sendHotLeadAlert({
        commentId: `sched_${String(item._id)}`,
        igUserId: platformsLabel,
        username: undefined,
        clientName,
        source: `Scheduler (${item.type})`,
        matchedKeyword: item.keywordTrigger || "POST",
        commentText: summary,
        whatsappLink: item.mediaUrl || "Open /dashboard/content to download PNG & copy caption",
        telegramChatIdOverride: client?.alertTelegramChatId,
      }).catch(() => undefined);

      const note = dryRun
        ? `[DRY_RUN] Processed for ${platformsLabel} at ${now.toISOString()}${
            publishNotes.length ? ` | ${publishNotes.join("; ")}` : ""
          }`
        : `${
            item.type === "reel_script" || !item.mediaUrl
              ? `Ready-to-post reminder sent for ${platformsLabel}`
              : `Processed for ${platformsLabel}`
          }${publishNotes.length ? ` | ${publishNotes.join("; ")}` : ""} (${now.toISOString()})`;

      item.status = "published";
      item.publishedAt = now;
      item.publishLog = note;
      await item.save();

      published += 1;
      items.push({ id: String(item._id), title: item.title, status: "published", note });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Scheduler publish error";
      item.status = "failed";
      item.publishLog = message;
      await item.save().catch(() => undefined);

      failed += 1;
      items.push({ id: String(item._id), title: item.title, status: "failed", note: message });
    }
  }

  return {
    checked: dueItems.length,
    published,
    failed,
    dryRun,
    items,
  };
}
