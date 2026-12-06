import { cookies } from "next/headers";
import { query } from "./db";
import { uuid } from "./ids";

export const SESSION_COOKIE = "boardora_session";
const TTL_MS = 14 * 86_400_000;

export type SessionUser = { id: string; email: string };

export async function createSession(userId: string, remember = true): Promise<string> {
  const id = uuid();
  const days = remember ? 14 : 1;
  const expires = new Date(Date.now() + days * 86_400_000);
  await query(`INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)`, [id, userId, expires.toISOString()]);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    expires: remember ? expires : undefined,
    maxAge: remember ? Math.floor(TTL_MS / 1000) : undefined,
  });
  return id;
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const id = jar.get(SESSION_COOKIE)?.value;
  if (id) await query(`DELETE FROM sessions WHERE id = $1`, [id]);
  jar.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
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
