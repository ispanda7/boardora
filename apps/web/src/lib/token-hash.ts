import { createHash, randomBytes } from "crypto";

/** Personal access token format: `bdr_` + 32 random bytes (hex). Only sha256 hex + prefix are stored. */
export const PAT_PREFIX = "bdr_";
const PAT_RE = /^bdr_[0-9a-f]{64}$/;

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function generatePat(): { token: string; hash: string; prefix: string } {
  const token = `${PAT_PREFIX}${randomBytes(32).toString("hex")}`;
  return { token, hash: sha256Hex(token), prefix: token.slice(0, 10) };
}

export function looksLikePat(token: string): boolean {
  return PAT_RE.test(token);
}

/** Extract the token from `Authorization: Bearer <token>`; null if absent/malformed. */
export function bearerToken(req: Request): string | null {
  const h = req.headers.get("authorization");
  if (!h) return null;
  const m = /^Bearer\s+(\S+)\s*$/i.exec(h);
  return m ? m[1]! : null;
}

/** Single-use password reset token (url-safe). */
export function generateResetToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("hex");
  return { token, hash: sha256Hex(token) };
}
