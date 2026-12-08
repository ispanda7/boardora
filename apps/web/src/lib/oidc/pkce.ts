import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "crypto";

export type OidcFlowCookie = {
  state: string;
  nonce: string;
  verifier: string;
  workspaceId: string;
  next: string;
  exp: number;
};

export function randomState(bytes = 16): string {
  return randomBytes(bytes).toString("base64url");
}

export function randomNonce(bytes = 16): string {
  return randomBytes(bytes).toString("base64url");
}

export function randomPkceVerifier(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function pkceChallengeS256(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

function keyFromSecret(secret: string): Buffer {
  return createHash("sha256").update(secret).digest();
}

/** Encrypt flow payload for a short-lived HttpOnly cookie. */
export function sealOidcCookie(payload: OidcFlowCookie, secret: string): string {
  const key = keyFromSecret(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plain = Buffer.from(JSON.stringify(payload), "utf8");
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64url");
}

export function openOidcCookie(token: string, secret: string): OidcFlowCookie | null {
  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 28) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const enc = raw.subarray(28);
    const key = keyFromSecret(secret);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
    const data = JSON.parse(plain) as OidcFlowCookie;
    if (!data?.state || !data.nonce || !data.verifier || !data.workspaceId || !data.exp) return null;
    if (data.exp <= Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
