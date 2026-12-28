import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import {
  ensureMultiClientReady,
  generateWebsiteLeadKey,
  slugifyClientName,
} from "@/lib/clients";
import { connectToDatabase } from "@/lib/mongodb";
import { sanitizePhoneNumber } from "@/lib/whatsapp";
import AutomationRule from "@/models/AutomationRule";
import Client from "@/models/Client";
import Lead from "@/models/Lead";

export const dynamic = "force-dynamic";

function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: unknown }).code === 11000
  );
}

function readOptionalString(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  try {
    await connectToDatabase();
    await ensureMultiClientReady();

    const [clients, leadCounts, ruleCounts] = await Promise.all([
      Client.find({}).sort({ isDefault: -1, createdAt: 1 }).lean(),
      Lead.aggregate<{ _id: unknown; count: number }>([
        { $group: { _id: "$clientId", count: { $sum: 1 } } },
      ]),
      AutomationRule.aggregate<{ _id: unknown; count: number }>([
        { $group: { _id: "$clientId", count: { $sum: 1 } } },
      ]),
    ]);

    const leadMap = new Map(leadCounts.map((row) => [String(row._id), row.count]));
    const ruleMap = new Map(ruleCounts.map((row) => [String(row._id), row.count]));

    const items = clients.map((client) => ({
      ...client,
      leadCount: leadMap.get(String(client._id)) ?? 0,
      ruleCount: ruleMap.get(String(client._id)) ?? 0,
    }));

    return NextResponse.json({ ok: true, items });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch clients";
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
    return NextResponse.json({ ok: false, error: "Body must be an object" }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const name = readOptionalString(record, "name");
  const rawPhone = readOptionalString(record, "whatsappNumber");

  if (!name || !rawPhone) {
    return NextResponse.json(
      { ok: false, error: "name and whatsappNumber are required" },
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
    await ensureMultiClientReady();

    const baseSlug = slugifyClientName(readOptionalString(record, "slug") ?? name);
    let slug = baseSlug;
    const slugExists = await Client.exists({ slug });
    if (slugExists) {
      slug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
    }

    const niche = readOptionalString(record, "niche");
    const brandTone = readOptionalString(record, "brandTone");
    const offerSummary = readOptionalString(record, "offerSummary");
    const igAccountId = readOptionalString(record, "igAccountId");
    const facebookPageId = readOptionalString(record, "facebookPageId");
    const linkedinOrgId = readOptionalString(record, "linkedinOrgId");
    const websiteUrl = readOptionalString(record, "websiteUrl");
    const alertTelegramChatId = readOptionalString(record, "alertTelegramChatId");
    const isActive = typeof record.isActive === "boolean" ? record.isActive : true;

    const created = await Client.create({
      name,
      slug,
      whatsappNumber,
      websiteLeadKey: generateWebsiteLeadKey(),
      isActive,
      isDefault: false,
      ...(niche ? { niche } : {}),
      ...(brandTone ? { brandTone } : {}),
      ...(offerSummary ? { offerSummary } : {}),
      ...(igAccountId ? { igAccountId } : {}),
      ...(facebookPageId ? { facebookPageId } : {}),
      ...(linkedinOrgId ? { linkedinOrgId } : {}),
      ...(websiteUrl ? { websiteUrl } : {}),
      ...(alertTelegramChatId ? { alertTelegramChatId } : {}),
    });

    return NextResponse.json(
      { ok: true, item: { ...created.toObject(), leadCount: 0, ruleCount: 0 } },
      { status: 201 }
    );
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return NextResponse.json(
        {
          ok: false,
          error: "A client with this slug, Instagram Account ID, or Facebook Page ID already exists",
        },
        { status: 409 }
      );
    }

    const message = error instanceof Error ? error.message : "Failed to create client";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
