import { query, withClient } from "../db";
import { uuid } from "../ids";
import { hashPassword, verifyPassword } from "../password";
import { generateResetToken, sha256Hex } from "../token-hash";
import { appBaseUrl, getMailer, passwordResetEmail } from "./mailer";
import { getUserPrefs } from "./user-prefs";

export const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 200;
const RESET_TTL_MS = 30 * 60_000;

export function validNewPassword(p: unknown): p is string {
  return typeof p === "string" && p.length >= MIN_PASSWORD_LENGTH && p.length <= MAX_PASSWORD_LENGTH;
}

/**
 * Creates a single-use 30-minute token and emails it. Silent when the user does not exist or has no
 * password (SSO-only), so callers can always answer `{ ok: true }` (no account enumeration).
 */
export async function requestPasswordReset(emailRaw: string): Promise<void> {
  const email = emailRaw.trim().toLowerCase();
  if (!email) return;
  const { rows } = await query<{ id: string; email: string; password_hash: string | null }>(
    `SELECT id, email, password_hash FROM users WHERE lower(email) = lower($1)`,
    [email],
  );
  const u = rows[0];
  if (!u || !u.password_hash) return;
  const { token, hash } = generateResetToken();
  await query(
    `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`,
    [uuid(), u.id, hash, new Date(Date.now() + RESET_TTL_MS).toISOString()],
  );
  const prefs = await getUserPrefs(u.id).catch(() => null);
  const mail = passwordResetEmail(prefs?.locale === "th" ? "th" : "en", {
    resetUrl: `${appBaseUrl()}/reset-password?token=${token}`,
  });
  await getMailer().sendMail({ to: u.email, ...mail });
}

export type ResetResult = { ok: true } | { ok: false; code: "INVALID_TOKEN" | "WEAK_PASSWORD" };

/** Consume a token, set the password, and invalidate every other unused token (and sessions) for the user. */
export async function resetPassword(token: unknown, password: unknown): Promise<ResetResult> {
  if (!validNewPassword(password)) return { ok: false, code: "WEAK_PASSWORD" };
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/i.test(token)) return { ok: false, code: "INVALID_TOKEN" };
  const hash = sha256Hex(token.toLowerCase());
  return withClient(async (c) => {
    await c.query("BEGIN");
    try {
      // Atomic claim: only one concurrent request can flip used_at.
      const { rows } = await c.query<{ user_id: string }>(
        `UPDATE password_reset_tokens SET used_at = now()
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
         RETURNING user_id`,
        [hash],
      );
      const row = rows[0];
      if (!row) {
        await c.query("ROLLBACK");
        return { ok: false as const, code: "INVALID_TOKEN" as const };
      }
      await c.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [hashPassword(password), row.user_id]);
      await c.query(`UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL`, [
        row.user_id,
      ]);
      // A reset implies the old credential may be compromised: drop existing sessions.
      await c.query(`DELETE FROM sessions WHERE user_id = $1`, [row.user_id]);
      await c.query("COMMIT");
      return { ok: true as const };
    } catch (e) {
      await c.query("ROLLBACK").catch(() => undefined);
      throw e;
    }
  });
}

export type ChangeResult = { ok: true } | { ok: false; code: "WRONG_PASSWORD" | "WEAK_PASSWORD" | "NO_PASSWORD" };

export async function changePassword(userId: string, current: unknown, next: unknown): Promise<ChangeResult> {
  if (!validNewPassword(next)) return { ok: false, code: "WEAK_PASSWORD" };
  const { rows } = await query<{ password_hash: string | null }>(`SELECT password_hash FROM users WHERE id = $1`, [
    userId,
  ]);
  const stored = rows[0]?.password_hash;
  if (!stored) return { ok: false, code: "NO_PASSWORD" };
  if (typeof current !== "string" || !verifyPassword(current, stored)) return { ok: false, code: "WRONG_PASSWORD" };
  await query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [hashPassword(next), userId]);
  return { ok: true };
}
