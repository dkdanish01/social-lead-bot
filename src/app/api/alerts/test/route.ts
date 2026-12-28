import { NextRequest, NextResponse } from "next/server";
import { sendHotLeadAlert } from "@/lib/alerts";
import { requireAdminApi } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest): Promise<NextResponse> {
  const denied = requireAdminApi(req);
  if (denied) return denied;

  try {
    const result = await sendHotLeadAlert({
      commentId: `test_${Date.now()}`,
      igUserId: "test_ig_user",
      username: "dashboard_test_user",
      matchedKeyword: "PRICE",
      commentText: "Test hot-lead alert triggered from the admin dashboard.",
      whatsappLink: "https://wa.me/919876543210?text=Test%20Alert",
      isTest: true,
    });

    return NextResponse.json(
      {
        ok: result.ok,
        dryRun: result.dryRun,
        skipped: result.skipped,
        channels: result.channels,
      },
      { status: result.ok ? 200 : 502 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to send test alert";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
