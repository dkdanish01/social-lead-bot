import crypto from "crypto";

export interface SignatureVerificationResult {
  valid: boolean;
  reason?: string;
}

const SHA256_PREFIX = "sha256=";
const HEX_64_REGEX = /^[0-9a-f]{64}$/i;

/**
 * Verifies Meta's `X-Hub-Signature-256` HMAC-SHA256 header against the raw request body
 * using constant-time comparison (`crypto.timingSafeEqual`).
 */
export function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string | undefined = process.env.META_APP_SECRET
): SignatureVerificationResult {
  const secret = appSecret?.trim();
  if (!secret) {
    return { valid: false, reason: "META_APP_SECRET is not configured" };
  }

  if (!signatureHeader || !signatureHeader.startsWith(SHA256_PREFIX)) {
    return { valid: false, reason: "Missing or malformed X-Hub-Signature-256 header" };
  }

  const providedHex = signatureHeader.slice(SHA256_PREFIX.length).trim();
  if (!HEX_64_REGEX.test(providedHex)) {
    return { valid: false, reason: "Invalid SHA-256 signature digest format" };
  }

  const expectedDigest = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest();

  const providedDigest = Buffer.from(providedHex, "hex");

  if (expectedDigest.length !== providedDigest.length) {
    return { valid: false, reason: "Signature digest length mismatch" };
  }

  const matches = crypto.timingSafeEqual(expectedDigest, providedDigest);
  return matches
    ? { valid: true }
    : { valid: false, reason: "X-Hub-Signature-256 verification failed" };
}
