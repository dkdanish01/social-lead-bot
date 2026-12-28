import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { ensureMultiClientReady } from "@/lib/clients";
import { connectToDatabase } from "@/lib/mongodb";
import WebhookEvent, {
  type WebhookChannel,
  type WebhookEventStatus,
} from "@/models/WebhookEvent";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES: WebhookEventStatus[] = [
  "processing",
  "processed",
  "ignored",
  "failed",
];
const ALLOWED_CHANNELS: WebhookChannel[] = [
  "instagram",
  "website",
  "facebook",
  "linkedin",
  "whatsapp",
];

export async function GET(req: NextRequest): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  try {
    await connectToDatabase();
    await ensureMultiClientReady();

    const { searchParams } = req.nextUrl;
    const rawStatus = searchParams.get("status")?.trim();
    const rawChannel = searchParams.get("channel")?.trim();
    const rawClientId = searchParams.get("clientId")?.trim();
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(searchParams.get("limit") ?? "40", 10) || 40)
    );

    const filter: Record<string, unknown> = {};
    if (rawClientId && rawClientId !== "all") {
      if (!mongoose.isValidObjectId(rawClientId)) {
        return NextResponse.json({ ok: false, error: "Invalid clientId" }, { status: 400 });
      }
      filter.clientId = new mongoose.Types.ObjectId(rawClientId);
    }
    if (rawStatus && ALLOWED_STATUSES.includes(rawStatus as WebhookEventStatus)) {
      filter.status = rawStatus;
    }
    if (rawChannel && ALLOWED_CHANNELS.includes(rawChannel as WebhookChannel)) {
      filter.channel = rawChannel;
    }

    const items = await WebhookEvent.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate("clientId", "name")
      .lean();

    return NextResponse.json({ ok: true, items });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch webhook events";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
