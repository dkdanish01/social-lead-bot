import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { ensureMultiClientReady } from "@/lib/clients";
import { connectToDatabase } from "@/lib/mongodb";
import ContentItem from "@/models/ContentItem";
import Lead from "@/models/Lead";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  try {
    await connectToDatabase();
    await ensureMultiClientReady();

    const { searchParams } = req.nextUrl;
    const rawClientId = searchParams.get("clientId")?.trim();
    const rawDays = Number.parseInt(searchParams.get("days") ?? "30", 10);
    const days = [7, 14, 30].includes(rawDays) ? rawDays : 30;

    const scopedFilter: Record<string, unknown> = {};
    if (rawClientId && rawClientId !== "all") {
      if (!mongoose.isValidObjectId(rawClientId)) {
        return NextResponse.json({ ok: false, error: "Invalid clientId" }, { status: 400 });
      }
      scopedFilter.clientId = new mongoose.Types.ObjectId(rawClientId);
    }

    const sinceDate = new Date();
    sinceDate.setUTCHours(0, 0, 0, 0);
    sinceDate.setUTCDate(sinceDate.getUTCDate() - (days - 1));

    const periodFilter = {
      ...scopedFilter,
      createdAt: { $gte: sinceDate },
    };

    const [
      totalLeads,
      repliedLeads,
      optedOutLeads,
      failedLeads,
      bySourceAgg,
      topKeywordsAgg,
      dailyAgg,
      contentAgg,
    ] = await Promise.all([
      Lead.countDocuments(periodFilter),
      Lead.countDocuments({ ...periodFilter, status: "replied" }),
      Lead.countDocuments({ ...periodFilter, status: "opted_out" }),
      Lead.countDocuments({ ...periodFilter, status: "failed" }),
      Lead.aggregate<{ _id: string; count: number }>([
        { $match: periodFilter },
        { $group: { _id: "$source", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Lead.aggregate<{ _id: string; count: number }>([
        { $match: { ...periodFilter, matchedKeyword: { $exists: true, $ne: "" } } },
        { $group: { _id: "$matchedKeyword", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      Lead.aggregate<{ _id: string; count: number }>([
        { $match: periodFilter },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      ContentItem.aggregate<{ _id: string; count: number }>([
        { $match: scopedFilter },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
    ]);

    const dailyMap = new Map(dailyAgg.map((row) => [row._id, row.count]));
    const dailySeries: Array<{ date: string; label: string; count: number }> = [];
    for (let i = 0; i < days; i += 1) {
      const d = new Date(sinceDate);
      d.setUTCDate(sinceDate.getUTCDate() + i);
      const isoDate = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
      dailySeries.push({ date: isoDate, label, count: dailyMap.get(isoDate) ?? 0 });
    }

    const contentByStatus: Record<string, number> = {
      draft: 0,
      approved: 0,
      scheduled: 0,
      published: 0,
    };
    for (const row of contentAgg) {
      contentByStatus[row._id] = row.count;
    }

    const responseRate =
      totalLeads > 0 ? Math.round((repliedLeads / totalLeads) * 100) : 0;

    return NextResponse.json({
      ok: true,
      days,
      totals: {
        totalLeads,
        repliedLeads,
        optedOutLeads,
        failedLeads,
        responseRate,
      },
      bySource: bySourceAgg.map((r) => ({ source: r._id, count: r.count })),
      topKeywords: topKeywordsAgg.map((r) => ({ keyword: r._id, count: r.count })),
      dailySeries,
      contentByStatus,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load analytics";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
