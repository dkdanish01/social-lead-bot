import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { ensureMultiClientReady } from "@/lib/clients";
import { isDryRun } from "@/lib/meta-api";
import { connectToDatabase } from "@/lib/mongodb";
import { processMetaWebhook } from "@/lib/webhook-processor";
import Client from "@/models/Client";

export const dynamic = "force-dynamic";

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
    return NextResponse.json({ ok: false, error: "Invalid request payload" }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const text = typeof record.text === "string" ? record.text.trim() : "";
  const username =
    typeof record.username === "string" && record.username.trim()
      ? record.username.trim().replace(/^@/, "")
      : "sim_test_user";
  const commentId =
    typeof record.commentId === "string" && record.commentId.trim()
      ? record.commentId.trim()
      : `sim_${Date.now()}`;
  const fromId =
    typeof record.fromId === "string" && record.fromId.trim()
      ? record.fromId.trim()
      : `sim_user_${username}`;
  const rawClientId = typeof record.clientId === "string" ? record.clientId.trim() : "";

  if (!text) {
    return NextResponse.json({ ok: false, error: "Comment text is required" }, { status: 400 });
  }

  try {
    await connectToDatabase();
    const defaultClient = await ensureMultiClientReady();

    let targetEntryId =
      defaultClient.igAccountId?.trim() ||
      process.env.IG_ACCOUNT_ID?.trim() ||
      "17841400000000000";

    let overrideClientId: string | undefined;
    if (rawClientId && rawClientId !== "all" && mongoose.isValidObjectId(rawClientId)) {
      const targetClient = await Client.findById(rawClientId)
        .select("_id igAccountId")
        .lean();
      if (targetClient) {
        overrideClientId = String(targetClient._id);
        if (targetClient.igAccountId) {
          targetEntryId = targetClient.igAccountId;
        }
      }
    }

    const payload = {
      object: "instagram",
      entry: [
        {
          id: targetEntryId,
          time: Math.floor(Date.now() / 1000),
          changes: [
            {
              field: "comments",
              value: {
                id: commentId,
                text,
                from: {
                  id: fromId,
                  username,
                },
              },
            },
          ],
        },
      ],
    };

    const result = await processMetaWebhook(payload, { overrideClientId });
    return NextResponse.json({
      ok: true,
      dryRun: isDryRun(),
      commentId,
      summary: result.summary,
      results: result.results,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Simulation failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
