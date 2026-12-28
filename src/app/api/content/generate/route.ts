import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { ensureMultiClientReady } from "@/lib/clients";
import { generateContentPack } from "@/lib/content-generator";
import { connectToDatabase } from "@/lib/mongodb";
import Client from "@/models/Client";
import type { ContentType } from "@/models/ContentItem";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES: ContentType[] = ["post", "carousel", "reel_script", "story"];
const ALLOWED_GOALS = ["leads", "viral", "trust", "offer"] as const;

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
    return NextResponse.json({ ok: false, error: "Invalid request body" }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const topic = typeof record.topic === "string" ? record.topic.trim() : "";
  if (!topic) {
    return NextResponse.json({ ok: false, error: "Topic is required" }, { status: 400 });
  }

  const rawType = typeof record.type === "string" ? record.type.trim() : "post";
  const type: ContentType = ALLOWED_TYPES.includes(rawType as ContentType)
    ? (rawType as ContentType)
    : "post";

  const rawGoal = typeof record.goal === "string" ? record.goal.trim() : "leads";
  const goal = (ALLOWED_GOALS as readonly string[]).includes(rawGoal)
    ? (rawGoal as (typeof ALLOWED_GOALS)[number])
    : "leads";

  const language = record.language === "english" ? "english" : "hinglish";
  const keywordTrigger =
    typeof record.keywordTrigger === "string" ? record.keywordTrigger.trim() : undefined;

  try {
    await connectToDatabase();
    const defaultClient = await ensureMultiClientReady();

    let client = defaultClient;
    const rawClientId = typeof record.clientId === "string" ? record.clientId.trim() : "";
    if (rawClientId && rawClientId !== "all" && mongoose.isValidObjectId(rawClientId)) {
      const found = await Client.findById(rawClientId).lean();
      if (found) {
        client = found;
      }
    }

    const pack = await generateContentPack({
      clientName: client.name,
      niche: client.niche,
      brandTone: client.brandTone,
      offerSummary: client.offerSummary,
      whatsappNumber: client.whatsappNumber,
      type,
      topic,
      goal,
      language,
      keywordTrigger,
    });

    return NextResponse.json({
      ok: true,
      clientId: String(client._id),
      clientName: client.name,
      pack,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to generate content";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
