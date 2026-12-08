import { err, json, readJson } from "@/lib/http";
import { query } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { clearRateLimit, hitRateLimit, peekRateLimit } from "@/lib/rate-limit";
import { createSession } from "@/lib/session";

function clientIp(req: Request): string {
  const xf = req.headers.get("x-forwarded-for");
  if (xf) return xf.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") || "local";
}

export async function POST(req: Request) {
  const body = await readJson<{ email?: string; password?: string; remember?: boolean; workspace_id?: string }>(req);
  if (!body?.email || !body.password) return err(400, "BAD_REQUEST", "Email and password required");
  const email = body.email.trim().toLowerCase();
  const key = `login:${clientIp(req)}:${email}`;
  const limited = peekRateLimit(key, 10, 5 * 60_000);
  if (!limited.ok) {
    return err(429, "RATE_LIMITED", "Too many sign-in attempts. Try again in a few minutes.");
  }
  const { rows } = await query<{ id: string; password_hash: string | null }>(
    `SELECT id, password_hash FROM users WHERE lower(email) = lower($1)`,
    [email],
  );
  const u = rows[0];
  if (!u || !verifyPassword(body.password, u.password_hash)) {
    hitRateLimit(key, 10, 5 * 60_000);
    return err(401, "INVALID_CREDENTIALS", "Incorrect email or password");
  }
  if (body.workspace_id) {
    const { rows: mem } = await query<{ role: string }>(
      `SELECT role FROM memberships WHERE workspace_id = $1 AND user_id = $2 AND joined_at IS NOT NULL`,
      [body.workspace_id, u.id],
    );
    if (!mem.length) {
      hitRateLimit(key, 10, 5 * 60_000);
      return err(403, "NOT_MEMBER", "Not a member of this workspace");
    }
    // When SSO is required, only the workspace owner may use password as break-glass.
    const { rows: wa } = await query<{ sso_required: boolean }>(
      `SELECT sso_required FROM workspace_auth WHERE workspace_id = $1`,
      [body.workspace_id],
    );
    if (wa[0]?.sso_required && mem[0]!.role !== "owner") {
      hitRateLimit(key, 10, 5 * 60_000);
      return err(403, "SSO_REQUIRED", "This workspace requires single sign-on");
    }
  }
  clearRateLimit(key);
  const ua = req.headers.get("user-agent") || undefined;
  const xf = req.headers.get("x-forwarded-for");
  const ip = xf ? xf.split(",")[0]!.trim() : req.headers.get("x-real-ip") || "local";
  await createSession(u.id, body.remember !== false, { authVia: "password", userAgent: ua, ip });
  return json({ ok: true });
}
