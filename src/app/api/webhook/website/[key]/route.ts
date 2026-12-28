import { NextRequest, NextResponse } from "next/server";
import { sendHotLeadAlert } from "@/lib/alerts";
import { connectToDatabase } from "@/lib/mongodb";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import { buildWhatsAppLink, sanitizePhoneNumber } from "@/lib/whatsapp";
import Client from "@/models/Client";
import Lead from "@/models/Lead";
import WebhookEvent from "@/models/WebhookEvent";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ key: string }>;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function clampText(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

async function parseIncomingBody(req: NextRequest): Promise<Record<string, unknown> | null> {
  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";

  if (
    contentType.includes("application/x-www-form-urlencoded") ||
    contentType.includes("multipart/form-data")
  ) {
    try {
      const formData = await req.formData();
      const obj: Record<string, unknown> = {};
      for (const [k, v] of formData.entries()) {
        if (typeof v === "string") obj[k] = v;
      }
      return obj;
    } catch {
      return null;
    }
  }

  try {
    const json: unknown = await req.json();
    if (json && typeof json === "object" && !Array.isArray(json)) {
      return json as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export async function OPTIONS(): Promise<NextResponse> {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * Public CORS-enabled website lead form intake endpoint.
 * Accepts JSON or HTML form submissions for a client's unique `websiteLeadKey`.
 */
export async function POST(
  req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const ip = extractClientIp(req.headers);
  const limit = checkRateLimit(`webform:${ip}`, 20, 5 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many submissions. Please try again shortly." },
      {
        status: 429,
        headers: {
          ...CORS_HEADERS,
          "Retry-After": String(limit.retryAfterSeconds),
        },
      }
    );
  }

  const { key } = await context.params;
  const cleanKey = key?.trim();

  if (!cleanKey || cleanKey.length < 12) {
    return NextResponse.json(
      { ok: false, error: "Invalid webhook key" },
      { status: 404, headers: CORS_HEADERS }
    );
  }

  const body = await parseIncomingBody(req);
  if (!body) {
    return NextResponse.json(
      { ok: false, error: "Malformed request payload" },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  // Optional honeypot spam trap for public website forms.
  if (clampText(body._gotcha, 100) || clampText(body.website_hp, 100)) {
    return NextResponse.json(
      { ok: true, ignored: true },
      { status: 200, headers: CORS_HEADERS }
    );
  }

  const fullName =
    clampText(body.fullName, 120) ??
    clampText(body.name, 120) ??
    "Website Visitor";
  const rawPhone =
    clampText(body.phone, 40) ??
    clampText(body.whatsapp, 40) ??
    clampText(body.mobile, 40);
  const email = clampText(body.email, 160)?.toLowerCase();
  const message =
    clampText(body.message, 1000) ??
    clampText(body.comment, 1000) ??
    clampText(body.inquiry, 1000) ??
    "Submitted website lead form";
  const pageUrl =
    clampText(body.pageUrl, 400) ??
    clampText(body.url, 400) ??
    clampText(req.headers.get("referer"), 400);

  if (!rawPhone && !email) {
    return NextResponse.json(
      { ok: false, error: "Please provide at least a phone number or email address" },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  let normalizedPhone: string | undefined;
  if (rawPhone) {
    try {
      normalizedPhone = sanitizePhoneNumber(rawPhone);
    } catch {
      normalizedPhone = undefined;
    }
  }

  try {
    await connectToDatabase();

    const client = await Client.findOne({
      websiteLeadKey: cleanKey,
      isActive: true,
    }).lean();

    if (!client) {
      return NextResponse.json(
        { ok: false, error: "Client webhook not found or paused" },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    // Build a quick-reply WhatsApp link to contact the lead (if they gave a valid number)
    // and return the client's WhatsApp URL so the form can redirect visitors cleanly.
    const leadWhatsappLink = normalizedPhone
      ? buildWhatsAppLink(
          normalizedPhone,
          `Hi ${fullName}! Thanks for reaching out to ${client.name}. How can we help?`
        )
      : buildWhatsAppLink(
          client.whatsappNumber,
          `Hi ${client.name}! I just submitted your website form (${fullName}).`
        );

    const clientWhatsappUrl = buildWhatsAppLink(
      client.whatsappNumber,
      `Hi ${client.name}! I'm ${fullName}. ${message.slice(0, 120)}`
    );

    const createdLead = await Lead.create({
      clientId: client._id,
      fullName,
      ...(normalizedPhone ? { phone: normalizedPhone } : {}),
      ...(email ? { email } : {}),
      ...(pageUrl ? { pageUrl } : {}),
      lastCommentText: message,
      source: "website_form",
      status: "new",
      whatsappLink: leadWhatsappLink,
    });

    const eventId = `web_${String(createdLead._id)}`;
    await WebhookEvent.create({
      clientId: client._id,
      channel: "website",
      eventId,
      eventType: "website_form",
      status: "processed",
      rawSummary: `[${client.name}] website_lead | from=${fullName} (${normalizedPhone ?? email}) | text="${message.slice(0, 60)}"`,
    });

    await sendHotLeadAlert({
      commentId: eventId,
      igUserId: normalizedPhone ?? email ?? fullName,
      username: undefined,
      clientName: client.name,
      source: "Website Form",
      matchedKeyword: "WEBSITE",
      commentText: `${fullName}: ${message}`,
      whatsappLink: leadWhatsappLink,
      telegramChatIdOverride: client.alertTelegramChatId,
    }).catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : "Alert error";
      console.error("[Alert] Website lead alert error:", msg);
    });

    return NextResponse.json(
      {
        ok: true,
        leadId: String(createdLead._id),
        clientName: client.name,
        whatsappUrl: clientWhatsappUrl,
      },
      { status: 201, headers: CORS_HEADERS }
    );
  } catch (error) {
    const messageText = error instanceof Error ? error.message : "Failed to save lead";
    return NextResponse.json(
      { ok: false, error: messageText },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
