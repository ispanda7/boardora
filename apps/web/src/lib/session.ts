import { cookies } from "next/headers";
import { query } from "./db";
import { uuid } from "./ids";

export const SESSION_COOKIE = "boardora_session";
const TTL_MS = 14 * 86_400_000;

export type SessionUser = { id: string; email: string };
export type AuthVia = "password" | "oidc";

export type CreateSessionOpts = {
  authVia?: AuthVia;
  userAgent?: string;
  ip?: string;
  idToken?: string | null;
};

export function sessionCookieOptions(remember = true, expires?: Date) {
  return {
    httpOnly: true as const,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    expires: remember && expires ? expires : undefined,
    maxAge: remember ? Math.floor(TTL_MS / 1000) : undefined,
  };
}

/** Insert a session row. Caller may set the cookie via cookies() or on a NextResponse. */
export async function insertSession(
  userId: string,
  remember = true,
  opts: CreateSessionOpts = {},
): Promise<{ id: string; expires: Date }> {
  const id = uuid();
  const days = remember ? 14 : 1;
  const expires = new Date(Date.now() + days * 86_400_000);
  const authVia = opts.authVia ?? "password";
  await query(
    `INSERT INTO sessions (id, user_id, expires_at, auth_via, user_agent, ip, id_token, last_seen_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now())`,
    [id, userId, expires.toISOString(), authVia, opts.userAgent ?? null, opts.ip ?? null, opts.idToken ?? null],
  );
  return { id, expires };
}

export async function createSession(userId: string, remember = true, opts: CreateSessionOpts = {}): Promise<string> {
  const { id, expires } = await insertSession(userId, remember, opts);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, id, sessionCookieOptions(remember, expires));
  return id;
}

export async function destroySession(): Promise<{ idToken: string | null; authVia: AuthVia | null }> {
  const jar = await cookies();
  const id = jar.get(SESSION_COOKIE)?.value;
  let idToken: string | null = null;
  let authVia: AuthVia | null = null;
  if (id) {
    const { rows } = await query<{ id_token: string | null; auth_via: AuthVia }>(
      `SELECT id_token, auth_via FROM sessions WHERE id = $1`,
      [id],
    );
    idToken = rows[0]?.id_token ?? null;
    authVia = rows[0]?.auth_via ?? null;
    await query(`DELETE FROM sessions WHERE id = $1`, [id]);
  }
  jar.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return { idToken, authVia };
}

export async function currentSessionId(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value ?? null;
}

export async function currentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const id = jar.get(SESSION_COOKIE)?.value;
  if (!id) return null;
  const { rows } = await query<{ id: string; email: string; expires_at: Date }>(
    `SELECT u.id, u.email, s.expires_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await query(`DELETE FROM sessions WHERE id = $1`, [id]);
    return null;
  }
  await query(`UPDATE sessions SET last_seen_at = now() WHERE id = $1`, [id]).catch(() => undefined);
  return { id: row.id, email: row.email };
}

export async function requireUser(): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) {
    const err = new Error("UNAUTHORIZED") as Error & { status: number };
    err.status = 401;
    throw err;
  }
  return u;
}

export type SessionRow = {
  id: string;
  auth_via: AuthVia;
  user_agent: string | null;
  ip: string | null;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  current: boolean;
};

export async function listUserSessions(userId: string, currentId: string | null): Promise<SessionRow[]> {
  const { rows } = await query<{
    id: string;
    auth_via: AuthVia;
    user_agent: string | null;
    ip: string | null;
    created_at: Date;
    last_seen_at: Date;
    expires_at: Date;
  }>(
    `SELECT id, auth_via, user_agent, ip, created_at, last_seen_at, expires_at
     FROM sessions WHERE user_id = $1 AND expires_at > now()
     ORDER BY last_seen_at DESC`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.id,
    auth_via: r.auth_via,
    user_agent: r.user_agent,
    ip: r.ip,
    created_at: new Date(r.created_at).toISOString(),
    last_seen_at: new Date(r.last_seen_at).toISOString(),
    expires_at: new Date(r.expires_at).toISOString(),
    current: !!currentId && r.id === currentId,
  }));
}

export async function revokeUserSession(userId: string, sessionId: string): Promise<boolean> {
  const { rowCount } = await query(`DELETE FROM sessions WHERE id = $1 AND user_id = $2`, [sessionId, userId]);
  return (rowCount ?? 0) > 0;
}
