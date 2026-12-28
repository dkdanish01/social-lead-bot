import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { connectToDatabase } from "@/lib/mongodb";
import Lead, { type LeadStatus } from "@/models/Lead";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES: LeadStatus[] = ["new", "replied", "opted_out", "failed"];

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(
  req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ ok: false, error: "Invalid lead ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const rawStatus =
    body && typeof body === "object" && "status" in body && typeof body.status === "string"
      ? body.status.trim()
      : "";

  if (!ALLOWED_STATUSES.includes(rawStatus as LeadStatus)) {
    return NextResponse.json(
      { ok: false, error: `Status must be one of: ${ALLOWED_STATUSES.join(", ")}` },
      { status: 400 }
    );
  }

  try {
    await connectToDatabase();
    const updated = await Lead.findByIdAndUpdate(
      id,
      {
        $set: { status: rawStatus as LeadStatus },
        ...(rawStatus === "replied" || rawStatus === "opted_out"
          ? { $unset: { errorMessage: "" } }
          : {}),
      },
      { returnDocument: "after" }
    ).lean();

    if (!updated) {
      return NextResponse.json({ ok: false, error: "Lead not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, item: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update lead";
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
    return NextResponse.json({ ok: false, error: "Invalid lead ID" }, { status: 400 });
  }

  try {
    await connectToDatabase();
    const deleted = await Lead.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ ok: false, error: "Lead not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete lead";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
