import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { ensureMultiClientReady } from "@/lib/clients";
import { connectToDatabase } from "@/lib/mongodb";
import Client from "@/models/Client";
import ContentItem, {
  type ContentPlatform,
  type ContentStatus,
  type ContentType,
} from "@/models/ContentItem";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES: ContentStatus[] = [
  "idea",
  "draft",
  "approved",
  "scheduled",
  "published",
  "failed",
];
const ALLOWED_TYPES: ContentType[] = ["post", "carousel", "reel_script", "story"];
const ALLOWED_PLATFORMS: ContentPlatform[] = [
  "instagram",
  "facebook",
  "linkedin",
  "whatsapp",
];

function readStr(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === "string" ? value.trim() : "";
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  try {
    await connectToDatabase();
    await ensureMultiClientReady();

    const { searchParams } = req.nextUrl;
    const rawClientId = searchParams.get("clientId")?.trim();
    const rawStatus = searchParams.get("status")?.trim();
    const rawType = searchParams.get("type")?.trim();

    const filter: Record<string, unknown> = {};
    if (rawClientId && rawClientId !== "all") {
      if (!mongoose.isValidObjectId(rawClientId)) {
        return NextResponse.json({ ok: false, error: "Invalid clientId" }, { status: 400 });
      }
      filter.clientId = new mongoose.Types.ObjectId(rawClientId);
    }
    if (rawStatus && ALLOWED_STATUSES.includes(rawStatus as ContentStatus)) {
      filter.status = rawStatus;
    }
    if (rawType && ALLOWED_TYPES.includes(rawType as ContentType)) {
      filter.type = rawType;
    }

    const items = await ContentItem.find(filter)
      .sort({ scheduledAt: 1, updatedAt: -1 })
      .limit(100)
      .populate("clientId", "name whatsappNumber")
      .lean();

    return NextResponse.json({ ok: true, items });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load content";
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
    return NextResponse.json({ ok: false, error: "Invalid body" }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const title = readStr(record, "title");
  const topic = readStr(record, "topic") || title;
  if (!title) {
    return NextResponse.json({ ok: false, error: "title is required" }, { status: 400 });
  }

  const rawType = readStr(record, "type");
  const type: ContentType = ALLOWED_TYPES.includes(rawType as ContentType)
    ? (rawType as ContentType)
    : "post";

  const rawStatus = readStr(record, "status");
  const status: ContentStatus = ALLOWED_STATUSES.includes(rawStatus as ContentStatus)
    ? (rawStatus as ContentStatus)
    : "draft";

  const platforms = Array.isArray(record.platforms)
    ? record.platforms.filter((p): p is ContentPlatform =>
        typeof p === "string" && ALLOWED_PLATFORMS.includes(p as ContentPlatform)
      )
    : ALLOWED_PLATFORMS;

  const hashtags = Array.isArray(record.hashtags)
    ? record.hashtags
        .filter((h): h is string => typeof h === "string" && h.trim().length > 0)
        .map((h) => (h.trim().startsWith("#") ? h.trim() : `#${h.trim()}`))
        .slice(0, 30)
    : [];

  const captionsObj =
    record.captions && typeof record.captions === "object"
      ? (record.captions as Record<string, unknown>)
      : {};

  const rawImageConfig =
    record.imageConfig && typeof record.imageConfig === "object"
      ? (record.imageConfig as Record<string, unknown>)
      : undefined;

  let scheduledAt: Date | undefined;
  if (typeof record.scheduledAt === "string" && record.scheduledAt.trim()) {
    const parsed = new Date(record.scheduledAt);
    if (Number.isNaN(parsed.getTime())) {
      return NextResponse.json({ ok: false, error: "Invalid scheduledAt date" }, { status: 400 });
    }
    scheduledAt = parsed;
  }

  try {
    await connectToDatabase();
    const defaultClient = await ensureMultiClientReady();

    let targetClientId = defaultClient._id;
    const rawClientId = readStr(record, "clientId");
    if (rawClientId && rawClientId !== "all" && mongoose.isValidObjectId(rawClientId)) {
      const found = await Client.findById(rawClientId).select("_id").lean();
      if (!found) {
        return NextResponse.json({ ok: false, error: "Client not found" }, { status: 404 });
      }
      targetClientId = found._id;
    }

    const keywordTrigger = readStr(record, "keywordTrigger").toUpperCase();
    const reelHook = readStr(record, "reelHook");
    const reelScript = typeof record.reelScript === "string" ? record.reelScript : "";
    const mediaUrl = readStr(record, "mediaUrl");

    const created = await ContentItem.create({
      clientId: targetClientId,
      title,
      type,
      topic,
      ...(keywordTrigger ? { keywordTrigger } : {}),
      ...(reelHook ? { reelHook } : {}),
      ...(reelScript ? { reelScript } : {}),
      captions: {
        instagram: readStr(captionsObj, "instagram"),
        facebook: readStr(captionsObj, "facebook"),
        linkedin: readStr(captionsObj, "linkedin"),
        whatsapp: readStr(captionsObj, "whatsapp"),
      },
      hashtags,
      ...(rawImageConfig
        ? {
            imageConfig: {
              headline: readStr(rawImageConfig, "headline"),
              subheadline: readStr(rawImageConfig, "subheadline"),
              ctaLabel: readStr(rawImageConfig, "ctaLabel"),
              handle: readStr(rawImageConfig, "handle"),
              theme: readStr(rawImageConfig, "theme") || "dark_bold",
              aspect: readStr(rawImageConfig, "aspect") || "portrait",
            },
          }
        : {}),
      ...(mediaUrl ? { mediaUrl } : {}),
      platforms: platforms.length > 0 ? platforms : ALLOWED_PLATFORMS,
      status: scheduledAt && status === "draft" ? "scheduled" : status,
      ...(scheduledAt ? { scheduledAt } : {}),
    });

    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save content";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
