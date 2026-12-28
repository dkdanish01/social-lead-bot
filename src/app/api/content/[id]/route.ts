import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { connectToDatabase } from "@/lib/mongodb";
import ContentItem, {
  type ContentPlatform,
  type ContentStatus,
  type ContentType,
} from "@/models/ContentItem";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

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

export async function PATCH(
  req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ ok: false, error: "Invalid content ID" }, { status: 400 });
  }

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
  const updates: Record<string, unknown> = {};

  if (typeof record.title === "string" && record.title.trim()) {
    updates.title = record.title.trim();
  }
  if (typeof record.topic === "string" && record.topic.trim()) {
    updates.topic = record.topic.trim();
  }
  if (typeof record.type === "string" && ALLOWED_TYPES.includes(record.type as ContentType)) {
    updates.type = record.type;
  }
  if (
    typeof record.status === "string" &&
    ALLOWED_STATUSES.includes(record.status as ContentStatus)
  ) {
    updates.status = record.status;
    if (record.status === "published") {
      updates.publishedAt = new Date();
    }
  }
  if (typeof record.keywordTrigger === "string") {
    updates.keywordTrigger = record.keywordTrigger.trim().toUpperCase();
  }
  if (typeof record.reelHook === "string") {
    updates.reelHook = record.reelHook.trim();
  }
  if (typeof record.reelScript === "string") {
    updates.reelScript = record.reelScript;
  }
  if (typeof record.mediaUrl === "string") {
    updates.mediaUrl = record.mediaUrl.trim();
  }
  if (Array.isArray(record.hashtags)) {
    updates.hashtags = record.hashtags
      .filter((h): h is string => typeof h === "string" && h.trim().length > 0)
      .map((h) => (h.trim().startsWith("#") ? h.trim() : `#${h.trim()}`))
      .slice(0, 30);
  }
  if (Array.isArray(record.platforms)) {
    const valid = record.platforms.filter(
      (p): p is ContentPlatform =>
        typeof p === "string" && ALLOWED_PLATFORMS.includes(p as ContentPlatform)
    );
    if (valid.length > 0) updates.platforms = valid;
  }
  if (record.captions && typeof record.captions === "object") {
    const caps = record.captions as Record<string, unknown>;
    updates.captions = {
      instagram: readStr(caps, "instagram"),
      facebook: readStr(caps, "facebook"),
      linkedin: readStr(caps, "linkedin"),
      whatsapp: readStr(caps, "whatsapp"),
    };
  }
  if (record.imageConfig && typeof record.imageConfig === "object") {
    const img = record.imageConfig as Record<string, unknown>;
    updates.imageConfig = {
      headline: readStr(img, "headline"),
      subheadline: readStr(img, "subheadline"),
      ctaLabel: readStr(img, "ctaLabel"),
      handle: readStr(img, "handle"),
      theme: readStr(img, "theme") || "dark_bold",
      aspect: readStr(img, "aspect") || "portrait",
    };
  }
  if (typeof record.scheduledAt === "string" && record.scheduledAt.trim()) {
    const parsed = new Date(record.scheduledAt);
    if (Number.isNaN(parsed.getTime())) {
      return NextResponse.json({ ok: false, error: "Invalid scheduledAt date" }, { status: 400 });
    }
    updates.scheduledAt = parsed;
  }

  try {
    await connectToDatabase();
    const updated = await ContentItem.findByIdAndUpdate(
      id,
      { $set: updates },
      { returnDocument: "after" }
    ).lean();

    if (!updated) {
      return NextResponse.json({ ok: false, error: "Content item not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, item: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update content";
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
    return NextResponse.json({ ok: false, error: "Invalid content ID" }, { status: 400 });
  }

  try {
    await connectToDatabase();
    const deleted = await ContentItem.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ ok: false, error: "Content item not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete content";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
