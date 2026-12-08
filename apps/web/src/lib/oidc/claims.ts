/** Pure id_token claim checks used after the library has verified the JWT signature. */

export type IdTokenClaims = {
  iss?: string;
  aud?: string | string[];
  exp?: number;
  nonce?: string;
  email?: string;
  email_verified?: boolean | string;
  sub?: string;
  preferred_username?: string;
};

export type ClaimFail =
  | "MISSING_ISS"
  | "BAD_ISS"
  | "MISSING_AUD"
  | "BAD_AUD"
  | "MISSING_EXP"
  | "EXPIRED"
  | "BAD_NONCE"
  | "MISSING_SUB"
  | "MISSING_EMAIL"
  | "EMAIL_UNVERIFIED";

export function audienceIncludes(aud: string | string[] | undefined, clientId: string): boolean {
  if (!aud) return false;
  if (typeof aud === "string") return aud === clientId;
  return aud.includes(clientId);
}

export function isEmailVerified(v: boolean | string | undefined): boolean {
  return v === true || v === "true";
}

/** Validate issuer, audience, expiry, nonce, sub, and verified email. */
export function validateIdTokenClaims(
  claims: IdTokenClaims,
  expect: { issuer: string; clientId: string; nonce: string; nowSec?: number },
): { ok: true } | { ok: false; reason: ClaimFail } {
  if (!claims.iss) return { ok: false, reason: "MISSING_ISS" };
  if (claims.iss !== expect.issuer) return { ok: false, reason: "BAD_ISS" };
  if (!claims.aud) return { ok: false, reason: "MISSING_AUD" };
  if (!audienceIncludes(claims.aud, expect.clientId)) return { ok: false, reason: "BAD_AUD" };
  if (typeof claims.exp !== "number") return { ok: false, reason: "MISSING_EXP" };
  const now = expect.nowSec ?? Math.floor(Date.now() / 1000);
  if (claims.exp <= now) return { ok: false, reason: "EXPIRED" };
  if (!claims.nonce || claims.nonce !== expect.nonce) return { ok: false, reason: "BAD_NONCE" };
  if (!claims.sub) return { ok: false, reason: "MISSING_SUB" };
  const email = (claims.email || "").trim().toLowerCase();
  if (!email) return { ok: false, reason: "MISSING_EMAIL" };
  if (!isEmailVerified(claims.email_verified)) return { ok: false, reason: "EMAIL_UNVERIFIED" };
  return { ok: true };
}
