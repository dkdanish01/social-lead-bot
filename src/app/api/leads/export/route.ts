import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { buildCsv } from "@/lib/csv";
import { ensureMultiClientReady } from "@/lib/clients";
import { connectToDatabase } from "@/lib/mongodb";
import Lead, { type LeadSource, type LeadStatus } from "@/models/Lead";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES: LeadStatus[] = ["new", "replied", "opted_out", "failed"];
const ALLOWED_SOURCES: LeadSource[] = [
  "instagram_comment",
  "website_form",
  "facebook_comment",
  "linkedin",
  "whatsapp",
  "manual",
];

export async function GET(req: NextRequest): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  try {
    await connectToDatabase();
    await ensureMultiClientReady();

    const { searchParams } = req.nextUrl;
    const rawStatus = searchParams.get("status")?.trim();
    const rawSource = searchParams.get("source")?.trim();
    const rawClientId = searchParams.get("clientId")?.trim();

    const filter: Record<string, unknown> = {};
    if (rawClientId && rawClientId !== "all" && mongoose.isValidObjectId(rawClientId)) {
      filter.clientId = new mongoose.Types.ObjectId(rawClientId);
    }
    if (rawStatus && ALLOWED_STATUSES.includes(rawStatus as LeadStatus)) {
      filter.status = rawStatus;
    }
    if (rawSource && ALLOWED_SOURCES.includes(rawSource as LeadSource)) {
      filter.source = rawSource;
    }

    const leads = await Lead.find(filter)
      .sort({ updatedAt: -1 })
      .limit(5000)
      .populate("clientId", "name")
      .lean();

    const csv = buildCsv(
      [
        "Client",
        "Source",
        "Name / Username",
        "Phone",
        "Email",
        "IG User ID",
        "Keyword",
        "Message / Comment",
        "Status",
        "WhatsApp Link",
        "Error",
        "Replied At",
        "Updated At",
      ],
      leads.map((lead) => {
        const clientObj = lead.clientId as unknown as { name?: string } | null;
        return [
          clientObj?.name ?? "",
          lead.source,
          lead.fullName ?? (lead.username ? `@${lead.username}` : ""),
          lead.phone ?? "",
          lead.email ?? "",
          lead.igUserId ?? "",
          lead.matchedKeyword ?? "",
          lead.lastCommentText,
          lead.status,
          lead.whatsappLink ?? "",
          lead.errorMessage ?? "",
          lead.repliedAt ? new Date(lead.repliedAt).toISOString() : "",
          lead.updatedAt ? new Date(lead.updatedAt).toISOString() : "",
        ];
      })
    );

    const filename = `social-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to export leads";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
