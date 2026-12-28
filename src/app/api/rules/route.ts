import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { ensureMultiClientReady } from "@/lib/clients";
import { connectToDatabase } from "@/lib/mongodb";
import { sanitizePhoneNumber } from "@/lib/whatsapp";
import AutomationRule from "@/models/AutomationRule";
import Client from "@/models/Client";

export const dynamic = "force-dynamic";

function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: unknown }).code === 11000
  );
}

function readStringField(obj: Record<string, unknown>, key: string): string {
  const value = obj[key];
  return typeof value === "string" ? value.trim() : "";
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  try {
    await connectToDatabase();
    await ensureMultiClientReady();

    const rawClientId = req.nextUrl.searchParams.get("clientId")?.trim();
    const filter: Record<string, unknown> = {};
    if (rawClientId && rawClientId !== "all") {
      if (!mongoose.isValidObjectId(rawClientId)) {
        return NextResponse.json({ ok: false, error: "Invalid clientId" }, { status: 400 });
      }
      filter.clientId = new mongoose.Types.ObjectId(rawClientId);
    }

    const items = await AutomationRule.find(filter)
      .sort({ isActive: -1, keyword: 1 })
      .populate("clientId", "name slug")
      .lean();

    return NextResponse.json({ ok: true, items });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch rules";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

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
    return NextResponse.json({ ok: false, error: "Request body must be an object" }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const keyword = readStringField(record, "keyword").toUpperCase();
  const replyMessage = readStringField(record, "replyMessage");
  const publicReplyText = readStringField(record, "publicReplyText");
  const rawPhone = readStringField(record, "whatsappNumber");
  const whatsappPrefillText = readStringField(record, "whatsappPrefillText");
  const rawClientId = readStringField(record, "clientId");
  const isActive = typeof record.isActive === "boolean" ? record.isActive : true;

  if (!keyword || !replyMessage || !rawPhone || !whatsappPrefillText) {
    return NextResponse.json(
      {
        ok: false,
        error: "keyword, replyMessage, whatsappNumber, and whatsappPrefillText are required",
      },
      { status: 400 }
    );
  }

  let whatsappNumber: string;
  try {
    whatsappNumber = sanitizePhoneNumber(rawPhone);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid WhatsApp number";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }

  try {
    await connectToDatabase();
    const defaultClient = await ensureMultiClientReady();

    let targetClientId = defaultClient._id;
    if (rawClientId && rawClientId !== "all") {
      if (!mongoose.isValidObjectId(rawClientId)) {
        return NextResponse.json({ ok: false, error: "Invalid clientId" }, { status: 400 });
      }
      const found = await Client.findById(rawClientId).select("_id").lean();
      if (!found) {
        return NextResponse.json({ ok: false, error: "Client not found" }, { status: 404 });
      }
      targetClientId = found._id;
    }

    const created = await AutomationRule.create({
      clientId: targetClientId,
      keyword,
      replyMessage,
      ...(publicReplyText ? { publicReplyText } : {}),
      whatsappNumber,
      whatsappPrefillText,
      isActive,
    });

    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return NextResponse.json(
        { ok: false, error: `A rule for keyword "${keyword}" already exists for this client` },
        { status: 409 }
      );
    }

    const message = error instanceof Error ? error.message : "Failed to create rule";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
