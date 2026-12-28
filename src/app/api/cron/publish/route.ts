import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { isRequestAuthenticated } from "@/lib/auth";
import { connectToDatabase } from "@/lib/mongodb";
import { runScheduledContentPublisher } from "@/lib/publisher";

export const dynamic = "force-dynamic";

function isAuthorizedCron(req: NextRequest): boolean {
  // Allow authenticated dashboard users to trigger manually.
  if (isRequestAuthenticated(req)) {
    return true;
  }

  const secret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get("authorization") ?? "";
  if (!secret || !authHeader.startsWith("Bearer ")) {
    return false;
  }

  const provided = authHeader.slice("Bearer ".length).trim();
  const providedBuf = crypto.createHash("sha256").update(provided, "utf8").digest();
  const expectedBuf = crypto.createHash("sha256").update(secret, "utf8").digest();
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

async function handleRun(req: NextRequest): Promise<NextResponse> {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectToDatabase();
    const result = await runScheduledContentPublisher();
    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Scheduler execution failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  return handleRun(req);
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  return handleRun(req);
}
