import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { connectToDatabase } from "@/lib/mongodb";
import { sanitizePhoneNumber } from "@/lib/whatsapp";
import AutomationRule from "@/models/AutomationRule";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: unknown }).code === 11000
  );
}

export async function PATCH(
  req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ ok: false, error: "Invalid rule ID" }, { status: 400 });
  }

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
  const updates: Record<string, unknown> = {};
  const unset: Record<string, string> = {};

  if (typeof record.keyword === "string") {
    const keyword = record.keyword.trim().toUpperCase();
    if (!keyword) {
      return NextResponse.json({ ok: false, error: "keyword cannot be empty" }, { status: 400 });
    }
    updates.keyword = keyword;
  }

  if (typeof record.replyMessage === "string") {
    const replyMessage = record.replyMessage.trim();
    if (!replyMessage) {
      return NextResponse.json({ ok: false, error: "replyMessage cannot be empty" }, { status: 400 });
    }
    updates.replyMessage = replyMessage;
  }

  if (typeof record.publicReplyText === "string") {
    const publicReplyText = record.publicReplyText.trim();
    if (publicReplyText) {
      updates.publicReplyText = publicReplyText;
    } else {
      unset.publicReplyText = "";
    }
  }

  if (typeof record.whatsappNumber === "string") {
    try {
      updates.whatsappNumber = sanitizePhoneNumber(record.whatsappNumber);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid WhatsApp number";
      return NextResponse.json({ ok: false, error: message }, { status: 400 });
    }
  }

  if (typeof record.whatsappPrefillText === "string") {
    const prefill = record.whatsappPrefillText.trim();
    if (!prefill) {
      return NextResponse.json(
        { ok: false, error: "whatsappPrefillText cannot be empty" },
        { status: 400 }
      );
    }
    updates.whatsappPrefillText = prefill;
  }

  if (typeof record.isActive === "boolean") {
    updates.isActive = record.isActive;
  }

  if (Object.keys(updates).length === 0 && Object.keys(unset).length === 0) {
    return NextResponse.json({ ok: false, error: "No valid fields to update" }, { status: 400 });
  }

  try {
    await connectToDatabase();
    const updated = await AutomationRule.findByIdAndUpdate(
      id,
      {
        ...(Object.keys(updates).length > 0 ? { $set: updates } : {}),
        ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
      },
      { returnDocument: "after" }
    ).lean();

    if (!updated) {
      return NextResponse.json({ ok: false, error: "Rule not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, item: updated });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return NextResponse.json(
        { ok: false, error: "Another rule with this keyword already exists" },
        { status: 409 }
      );
    }

    const message = error instanceof Error ? error.message : "Failed to update rule";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ ok: false, error: "Invalid rule ID" }, { status: 400 });
  }

  try {
    await connectToDatabase();
    const deleted = await AutomationRule.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ ok: false, error: "Rule not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete rule";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
