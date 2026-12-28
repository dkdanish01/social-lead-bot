import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { ensureMultiClientReady } from "@/lib/clients";
import { connectToDatabase } from "@/lib/mongodb";
import { buildWhatsAppLink, sanitizePhoneNumber } from "@/lib/whatsapp";
import Client from "@/models/Client";
import Lead, { type LeadSource, type LeadStatus } from "@/models/Lead";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES: LeadStatus[] = ["new", "replied", "opted_out", "failed"];
const ALLOWED_SOURCES: LeadSource[] = [
  "instagram_comment",
  "website_form",
  "facebook_comment",
  "linkedin",
  "whatsapp",
  "manual",
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  try {
    await connectToDatabase();
    await ensureMultiClientReady();

    const { searchParams } = req.nextUrl;
    const rawStatus = searchParams.get("status")?.trim();
    const rawSource = searchParams.get("source")?.trim();
    const rawClientId = searchParams.get("clientId")?.trim();
    const queryText = searchParams.get("q")?.trim();
    const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(searchParams.get("limit") ?? "25", 10) || 25)
    );

    const filter: Record<string, unknown> = {};
    if (rawClientId && rawClientId !== "all") {
      if (!mongoose.isValidObjectId(rawClientId)) {
        return NextResponse.json({ ok: false, error: "Invalid clientId" }, { status: 400 });
      }
      filter.clientId = new mongoose.Types.ObjectId(rawClientId);
    }

    if (rawStatus && ALLOWED_STATUSES.includes(rawStatus as LeadStatus)) {
      filter.status = rawStatus;
    }

    if (rawSource && ALLOWED_SOURCES.includes(rawSource as LeadSource)) {
      filter.source = rawSource;
    }

    if (queryText) {
      const regex = new RegExp(escapeRegex(queryText), "i");
      filter.$or = [
        { username: regex },
        { fullName: regex },
        { phone: regex },
        { email: regex },
        { igUserId: regex },
        { matchedKeyword: regex },
        { lastCommentText: regex },
      ];
    }

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      Lead.find(filter)
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("clientId", "name slug")
        .lean(),
      Lead.countDocuments(filter),
    ]);

    return NextResponse.json({
      ok: true,
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch leads";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

/**
 * Manual lead intake from dashboard (e.g., LinkedIn DM, call, or referral).
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, error: "Invalid body" }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const fullName = typeof record.fullName === "string" ? record.fullName.trim() : "";
  const rawPhone = typeof record.phone === "string" ? record.phone.trim() : "";
  const email = typeof record.email === "string" ? record.email.trim().toLowerCase() : "";
  const message =
    typeof record.message === "string" && record.message.trim()
      ? record.message.trim()
      : "Added manually";
  const rawSource = typeof record.source === "string" ? record.source.trim() : "manual";
  const source: LeadSource = ALLOWED_SOURCES.includes(rawSource as LeadSource)
    ? (rawSource as LeadSource)
    : "manual";

  if (!fullName && !rawPhone && !email) {
    return NextResponse.json(
      { ok: false, error: "Provide at least a name, phone, or email" },
      { status: 400 }
    );
  }

  try {
    await connectToDatabase();
    const defaultClient = await ensureMultiClientReady();

    let targetClientId = defaultClient._id;
    let clientName = defaultClient.name;
    if (typeof record.clientId === "string" && mongoose.isValidObjectId(record.clientId)) {
      const found = await Client.findById(record.clientId).select("name").lean();
      if (found) {
        targetClientId = found._id;
        clientName = found.name;
      }
    }

    let phone: string | undefined;
    let whatsappLink: string | undefined;
    if (rawPhone) {
      try {
        phone = sanitizePhoneNumber(rawPhone);
        whatsappLink = buildWhatsAppLink(
          phone,
          `Hi ${fullName || "there"}! Following up from ${clientName}.`
        );
      } catch {
        phone = undefined;
      }
    }

    const created = await Lead.create({
      clientId: targetClientId,
      ...(fullName ? { fullName } : {}),
      ...(phone ? { phone } : {}),
      ...(email ? { email } : {}),
      lastCommentText: message,
      source,
      status: "new",
      ...(whatsappLink ? { whatsappLink } : {}),
    });

    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (error) {
    const messageText = error instanceof Error ? error.message : "Failed to create lead";
    return NextResponse.json({ ok: false, error: messageText }, { status: 500 });
  }
}
