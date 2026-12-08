import { err, json, readJson } from "@/lib/http";
import { hitRateLimit } from "@/lib/rate-limit";
import { changePassword } from "@/lib/server/password-reset";
import { currentUser } from "@/lib/session";

/** Session cookie only (Bearer PATs cannot change the password). */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const body = await readJson<{ current_password?: unknown; new_password?: unknown }>(req);
  if (!body) return err(400, "BAD_REQUEST");
  const limited = hitRateLimit(`chpw:${user.id}`, 10, 15 * 60_000);
  if (!limited.ok) return err(429, "RATE_LIMITED", "Too many attempts. Try again later.");
  const r = await changePassword(user.id, body.current_password, body.new_password);
  if (!r.ok) {
    if (r.code === "WEAK_PASSWORD") return err(400, "WEAK_PASSWORD", "Password must be at least 8 characters");
    if (r.code === "NO_PASSWORD") return err(400, "NO_PASSWORD", "This account signs in with SSO");
    return err(403, "WRONG_PASSWORD", "Current password is incorrect");
  }
  return json({ ok: true });
}
