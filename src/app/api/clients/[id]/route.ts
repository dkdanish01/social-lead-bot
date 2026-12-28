import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { ensureMultiClientReady, generateWebsiteLeadKey } from "@/lib/clients";
import { connectToDatabase } from "@/lib/mongodb";
import { sanitizePhoneNumber } from "@/lib/whatsapp";
import AutomationRule from "@/models/AutomationRule";
import Client from "@/models/Client";
import Lead from "@/models/Lead";
import WebhookEvent from "@/models/WebhookEvent";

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

const OPTIONAL_STRING_FIELDS = [
  "niche",
  "brandTone",
  "offerSummary",
  "igAccountId",
  "facebookPageId",
  "linkedinOrgId",
  "websiteUrl",
  "alertTelegramChatId",
] as const;

export async function GET(
  req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ ok: false, error: "Invalid client ID" }, { status: 400 });
  }

  try {
    await connectToDatabase();
    const item = await Client.findById(id).lean();
    if (!item) {
      return NextResponse.json({ ok: false, error: "Client not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load client";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ ok: false, error: "Invalid client ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, error: "Body must be an object" }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const updates: Record<string, unknown> = {};
  const unset: Record<string, string> = {};

  if (typeof record.name === "string") {
    const name = record.name.trim();
    if (!name) {
      return NextResponse.json({ ok: false, error: "name cannot be empty" }, { status: 400 });
    }
    updates.name = name;
  }

  if (typeof record.whatsappNumber === "string") {
    try {
      updates.whatsappNumber = sanitizePhoneNumber(record.whatsappNumber);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid WhatsApp number";
      return NextResponse.json({ ok: false, error: message }, { status: 400 });
    }
  }

  for (const field of OPTIONAL_STRING_FIELDS) {
    if (typeof record[field] === "string") {
      const value = (record[field] as string).trim();
      if (value) {
        updates[field] = value;
      } else {
        unset[field] = "";
      }
    }
  }

  if (typeof record.isActive === "boolean") {
    updates.isActive = record.isActive;
  }

  if (record.rotateKey === true) {
    updates.websiteLeadKey = generateWebsiteLeadKey();
  }

  try {
    await connectToDatabase();
    await ensureMultiClientReady();

    if (record.isDefault === true) {
      await Client.updateMany({ _id: { $ne: id } }, { $set: { isDefault: false } });
      updates.isDefault = true;
    }

    if (Object.keys(updates).length === 0 && Object.keys(unset).length === 0) {
      return NextResponse.json({ ok: false, error: "No valid fields to update" }, { status: 400 });
    }

    const updated = await Client.findByIdAndUpdate(
      id,
      {
        ...(Object.keys(updates).length > 0 ? { $set: updates } : {}),
        ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
      },
      { returnDocument: "after" }
    ).lean();

    if (!updated) {
      return NextResponse.json({ ok: false, error: "Client not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, item: updated });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Another client already uses that Instagram Account ID or Facebook Page ID",
        },
        { status: 409 }
      );
    }

    const message = error instanceof Error ? error.message : "Failed to update client";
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
    return NextResponse.json({ ok: false, error: "Invalid client ID" }, { status: 400 });
  }

  try {
    await connectToDatabase();
    const target = await Client.findById(id).lean();
    if (!target) {
      return NextResponse.json({ ok: false, error: "Client not found" }, { status: 404 });
    }

    if (target.isDefault) {
      return NextResponse.json(
        {
          ok: false,
          error: "Cannot delete the default client. Set another client as default first.",
        },
        { status: 400 }
      );
    }

    await Promise.all([
      AutomationRule.deleteMany({ clientId: target._id }),
      Lead.deleteMany({ clientId: target._id }),
      WebhookEvent.deleteMany({ clientId: target._id }),
      Client.deleteOne({ _id: target._id }),
    ]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete client";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
