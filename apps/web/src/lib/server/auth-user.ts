import { query } from "../db";
import { uuid } from "../ids";
import { currentUser, type SessionUser } from "../session";
import { bearerToken, generatePat, looksLikePat, sha256Hex } from "../token-hash";

export { bearerToken, generatePat, looksLikePat, sha256Hex } from "../token-hash";

/** Resolve a Bearer PAT to its owner. Skips revoked tokens and bumps last_used_at. */
export async function userFromPat(token: string): Promise<SessionUser | null> {
  if (!looksLikePat(token)) return null;
  const { rows } = await query<{ id: string; email: string; token_id: string }>(
    `SELECT u.id, u.email, t.id AS token_id
     FROM personal_access_tokens t JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = $1 AND t.revoked_at IS NULL`,
    [sha256Hex(token)],
  );
  const row = rows[0];
  if (!row) return null;
  await query(`UPDATE personal_access_tokens SET last_used_at = now() WHERE id = $1`, [row.token_id]).catch(
    () => undefined,
  );
  return { id: row.id, email: row.email };
}

/**
 * Cookie session OR `Authorization: Bearer bdr_...`. An explicit Bearer header wins; a bad Bearer
 * never falls back to the cookie (so a revoked token cannot be masked by an ambient session).
 */
export async function currentUserFromRequest(req: Request): Promise<SessionUser | null> {
  const token = bearerToken(req);
  if (token) return userFromPat(token);
  return currentUser();
}

export type PatInfo = {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
};

export async function listPats(userId: string): Promise<PatInfo[]> {
  const { rows } = await query<{
    id: string;
    name: string;
    prefix: string;
    created_at: Date;
    last_used_at: Date | null;
  }>(
    `SELECT id, name, prefix, created_at, last_used_at FROM personal_access_tokens
     WHERE user_id = $1 AND revoked_at IS NULL ORDER BY created_at DESC`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    prefix: r.prefix,
    created_at: new Date(r.created_at).toISOString(),
    last_used_at: r.last_used_at ? new Date(r.last_used_at).toISOString() : null,
  }));
}

export async function createPat(
  userId: string,
  name: string,
): Promise<{ id: string; name: string; prefix: string; token: string }> {
  const { token, hash, prefix } = generatePat();
  const id = uuid();
  await query(
    `INSERT INTO personal_access_tokens (id, user_id, name, token_hash, prefix) VALUES ($1, $2, $3, $4, $5)`,
    [id, userId, name, hash, prefix],
  );
  return { id, name, prefix, token };
}

export async function revokePat(userId: string, id: string): Promise<boolean> {
  const { rowCount } = await query(
    `UPDATE personal_access_tokens SET revoked_at = now() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL`,
    [id, userId],
  );
  return (rowCount ?? 0) > 0;
}
