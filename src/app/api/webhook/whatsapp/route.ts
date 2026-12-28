import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { sendHotLeadAlert } from "@/lib/alerts";
import { ensureMultiClientReady } from "@/lib/clients";
import { isDryRun } from "@/lib/meta-api";
import { verifyMetaSignature } from "@/lib/meta-signature";
import { connectToDatabase } from "@/lib/mongodb";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { sendWhatsAppCloudText } from "@/lib/whatsapp-cloud";
import Lead from "@/models/Lead";
import WebhookEvent from "@/models/WebhookEvent";

export const dynamic = "force-dynamic";

const STOP_REGEX = /\bSTOP\b/i;

function safeTokenEquals(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { searchParams } = req.nextUrl;
  const mode = searchParams.get("hub.mode");
  const verifyToken = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const expectedToken = process.env.META_VERIFY_TOKEN?.trim();

  if (
    mode === "subscribe" &&
    expectedToken &&
    verifyToken &&
    challenge !== null &&
    safeTokenEquals(verifyToken, expectedToken)
  ) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const rawBody = await req.text();
  const allowUnsigned = process.env.ALLOW_UNSIGNED_WEBHOOKS === "true";

  if (!allowUnsigned) {
    const verification = verifyMetaSignature(
      rawBody,
      req.headers.get("x-hub-signature-256")
    );
    if (!verification.valid) {
      return NextResponse.json(
        { ok: false, error: verification.reason ?? "Invalid signature" },
        { status: 401 }
      );
    }
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: "Malformed JSON" }, { status: 400 });
  }

  if (!isRecord(payload) || payload.object !== "whatsapp_business_account") {
    return NextResponse.json({ ok: true, processed: 0, ignored: 1 });
  }

  try {
    await connectToDatabase();
    const defaultClient = await ensureMultiClientReady();
    const autoReplyEnabled = process.env.WHATSAPP_AUTO_REPLY_ENABLED === "true";

    let processed = 0;
    let duplicates = 0;
    const entries = Array.isArray(payload.entry) ? payload.entry : [];

    for (const rawEntry of entries) {
      if (!isRecord(rawEntry) || !Array.isArray(rawEntry.changes)) continue;

      for (const rawChange of rawEntry.changes) {
        if (!isRecord(rawChange) || rawChange.field !== "messages") continue;
        const value = isRecord(rawChange.value) ? rawChange.value : null;
        if (!value || !Array.isArray(value.messages)) continue;

        const contacts = Array.isArray(value.contacts) ? value.contacts : [];
        const firstContact = isRecord(contacts[0]) ? contacts[0] : null;
        const profile =
          firstContact && isRecord(firstContact.profile) ? firstContact.profile : null;
        const contactName =
          profile && typeof profile.name === "string" ? profile.name.trim() : undefined;

        for (const rawMsg of value.messages) {
          if (!isRecord(rawMsg)) continue;
          const msgId = typeof rawMsg.id === "string" ? rawMsg.id.trim() : "";
          const from = typeof rawMsg.from === "string" ? rawMsg.from.replace(/\D/g, "") : "";
          const textObj = isRecord(rawMsg.text) ? rawMsg.text : null;
          const textBody =
            textObj && typeof textObj.body === "string" ? textObj.body.trim() : "";

          if (!msgId || !from) continue;

          try {
            await WebhookEvent.create({
              clientId: defaultClient._id,
              channel: "whatsapp",
              eventId: msgId,
              eventType: "whatsapp_message",
              status: "processing",
              rawSummary: `[${defaultClient.name}] wa_in | from=${contactName ?? from} | text="${textBody.slice(0, 60)}"`,
            });
          } catch (error) {
            if (isRecord(error) && error.code === 11000) {
              duplicates += 1;
              continue;
            }
            throw error;
          }

          const isOptOut = STOP_REGEX.test(textBody);
          const waLink = buildWhatsAppLink(from);

          await Lead.findOneAndUpdate(
            { clientId: defaultClient._id, phone: from },
            {
              $set: {
                clientId: defaultClient._id,
                ...(contactName ? { fullName: contactName } : {}),
                phone: from,
                lastCommentText: textBody || "[Non-text WhatsApp message]",
                source: "whatsapp",
                status: isOptOut ? "opted_out" : "new",
                whatsappLink: waLink,
              },
            },
            { upsert: true }
          );

          if (!isOptOut && autoReplyEnabled) {
            await sendWhatsAppCloudText({
              to: from,
              message: `Thanks for messaging ${defaultClient.name}! Our team will reply shortly. (Reply STOP to opt out.)`,
            });
          }

          await WebhookEvent.updateOne(
            { eventId: msgId },
            { $set: { status: "processed" } }
          );

          if (!isOptOut) {
            await sendHotLeadAlert({
              commentId: msgId,
              igUserId: from,
              clientName: defaultClient.name,
              source: "WhatsApp Cloud",
              matchedKeyword: "WHATSAPP",
              commentText: textBody || "[Media message]",
              whatsappLink: waLink,
              telegramChatIdOverride: defaultClient.alertTelegramChatId,
            }).catch(() => undefined);
          }

          processed += 1;
        }
      }
    }

    return NextResponse.json({
      ok: true,
      dryRun: isDryRun(),
      processed,
      duplicates,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "WhatsApp webhook error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
