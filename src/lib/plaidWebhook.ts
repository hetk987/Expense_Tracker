import "server-only";
import { createHash, timingSafeEqual } from "crypto";
import { decodeProtectedHeader, importJWK, jwtVerify, type JWK } from "jose";
import { plaidClient } from "./plaidClient";

type VerificationKey = Awaited<ReturnType<typeof importJWK>>;

// Plaid rotates signing keys rarely; caching by kid avoids a Plaid round trip
// on every webhook. A warm serverless instance keeps this between requests.
const keyCache = new Map<string, VerificationKey>();

async function getVerificationKey(kid: string): Promise<VerificationKey | null> {
  const cached = keyCache.get(kid);
  if (cached) return cached;

  const { data } = await plaidClient.webhookVerificationKeyGet({ key_id: kid });
  // A key with expired_at set has been rotated out and must not be trusted.
  if (data.key.expired_at !== null) return null;

  const key = await importJWK(data.key as unknown as JWK, "ES256");
  keyCache.set(kid, key);
  return key;
}

/**
 * Verifies a Plaid webhook per https://plaid.com/docs/api/webhooks/webhook-verification/
 *
 * The `Plaid-Verification` header is an ES256 JWT signed by Plaid. It must be
 * at most 5 minutes old, and its `request_body_sha256` claim must equal the
 * SHA-256 of the exact raw request body (so the body has to be read as text,
 * not re-serialized JSON).
 */
export async function verifyPlaidWebhook(
  rawBody: string,
  verificationHeader: string | null,
): Promise<boolean> {
  if (!verificationHeader) return false;

  try {
    const header = decodeProtectedHeader(verificationHeader);
    if (header.alg !== "ES256" || !header.kid) return false;

    const key = await getVerificationKey(header.kid);
    if (!key) return false;

    const { payload } = await jwtVerify(verificationHeader, key, {
      algorithms: ["ES256"],
      maxTokenAge: "5 min",
    });

    const claimed = payload.request_body_sha256;
    if (typeof claimed !== "string") return false;

    const actual = createHash("sha256").update(rawBody, "utf8").digest("hex");
    const a = Buffer.from(actual, "utf8");
    const b = Buffer.from(claimed, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch (error) {
    console.warn(
      "Plaid webhook verification failed:",
      error instanceof Error ? error.message : error,
    );
    return false;
  }
}
