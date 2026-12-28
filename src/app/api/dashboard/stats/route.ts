import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { ensureMultiClientReady } from "@/lib/clients";
import { getRuntimeEnvStatus } from "@/lib/env-status";
import { connectToDatabase } from "@/lib/mongodb";
import AutomationRule from "@/models/AutomationRule";
import Client from "@/models/Client";
import Lead from "@/models/Lead";
import WebhookEvent from "@/models/WebhookEvent";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  try {
    await connectToDatabase();
    await ensureMultiClientReady();

    const rawClientId = req.nextUrl.searchParams.get("clientId")?.trim();
    const scopedFilter: Record<string, unknown> = {};
    if (rawClientId && rawClientId !== "all") {
      if (!mongoose.isValidObjectId(rawClientId)) {
        return NextResponse.json({ ok: false, error: "Invalid clientId" }, { status: 400 });
      }
      scopedFilter.clientId = new mongoose.Types.ObjectId(rawClientId);
    }

    const [
      totalClients,
      totalLeads,
      repliedLeads,
      optedOutLeads,
      failedLeads,
      websiteLeads,
      activeRules,
      totalRules,
      recentLeads,
      recentEvents,
      failedEvents,
    ] = await Promise.all([
      Client.countDocuments({ isActive: true }),
      Lead.countDocuments(scopedFilter),
      Lead.countDocuments({ ...scopedFilter, status: "replied" }),
      Lead.countDocuments({ ...scopedFilter, status: "opted_out" }),
      Lead.countDocuments({ ...scopedFilter, status: "failed" }),
      Lead.countDocuments({ ...scopedFilter, source: "website_form" }),
      AutomationRule.countDocuments({ ...scopedFilter, isActive: true }),
      AutomationRule.countDocuments(scopedFilter),
      Lead.find(scopedFilter)
        .sort({ updatedAt: -1 })
        .limit(6)
        .select(
          "clientId igUserId username fullName phone email source matchedKeyword lastCommentText status whatsappLink repliedAt updatedAt"
        )
        .lean(),
      WebhookEvent.find(scopedFilter)
        .sort({ createdAt: -1 })
        .limit(6)
        .select("clientId channel eventId status rawSummary errorMessage createdAt")
        .lean(),
      WebhookEvent.countDocuments({ ...scopedFilter, status: "failed" }),
    ]);

    return NextResponse.json({
      ok: true,
      stats: {
        totalClients,
        totalLeads,
        repliedLeads,
        optedOutLeads,
        failedLeads,
        websiteLeads,
        activeRules,
        totalRules,
        failedEvents,
      },
      env: getRuntimeEnvStatus(),
      recentLeads,
      recentEvents,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load dashboard stats";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
