import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { isDryRun } from "@/lib/meta-api";
import { verifyMetaSignature } from "@/lib/meta-signature";
import { processMetaWebhook } from "@/lib/webhook-processor";

export const dynamic = "force-dynamic";

function safeTokenEquals(provided: string, expected: string): boolean {
  const providedBuf = Buffer.from(provided, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");

  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Meta webhook verification handshake.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const { searchParams } = req.nextUrl;
  const mode = searchParams.get("hub.mode");
  const verifyToken = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const expectedToken = process.env.META_VERIFY_TOKEN?.trim();

  if (
    mode === "subscribe" &&
    expectedToken &&
    verifyToken &&
    challenge !== null &&
    safeTokenEquals(verifyToken, expectedToken)
  ) {
    return new NextResponse(challenge, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  }

  return new NextResponse("Forbidden", {
    status: 403,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

/**
 * Meta webhook event receiver (Instagram comments).
 * Reads raw text before JSON parsing so HMAC-SHA256 verification matches exact bytes.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const rawBody = await req.text();
  const allowUnsigned = process.env.ALLOW_UNSIGNED_WEBHOOKS === "true";

  if (!allowUnsigned) {
    const signatureHeader = req.headers.get("x-hub-signature-256");
    const verification = verifyMetaSignature(rawBody, signatureHeader);

    if (!verification.valid) {
      return NextResponse.json(
        {
          ok: false,
          error: verification.reason ?? "Invalid webhook signature",
        },
        { status: 401 }
      );
    }
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "Malformed JSON payload",
      },
      { status: 400 }
    );
  }

  try {
    const result = await processMetaWebhook(payload);

    return NextResponse.json(
      {
        ok: true,
        dryRun: isDryRun(),
        summary: result.summary,
        results: result.results,
      },
      { status: 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to process webhook event";
    console.error("[Webhook] Unhandled processing error:", message);

    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
