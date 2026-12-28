import { NextRequest, NextResponse } from "next/server";
import { isAuthConfigured, isRequestAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<NextResponse> {
  return NextResponse.json({
    ok: true,
    configured: isAuthConfigured(),
    authenticated: isRequestAuthenticated(req),
  });
}
