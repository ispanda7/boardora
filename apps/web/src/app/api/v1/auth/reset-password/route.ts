import { err, json, readJson } from "@/lib/http";
import { hitRateLimit } from "@/lib/rate-limit";
import { resetPassword } from "@/lib/server/password-reset";

function clientIp(req: Request): string {
  const xf = req.headers.get("x-forwarded-for");
  if (xf) return xf.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") || "local";
}

/** Public (authorised by possession of the single-use emailed token). */
export async function POST(req: Request) {
  const body = await readJson<{ token?: unknown; password?: unknown }>(req);
  if (!body) return err(400, "BAD_REQUEST");
  const limited = hitRateLimit(`reset:${clientIp(req)}`, 20, 15 * 60_000);
  if (!limited.ok) return err(429, "RATE_LIMITED", "Too many attempts. Try again later.");
  const r = await resetPassword(body.token, body.password);
  if (!r.ok) {
    if (r.code === "WEAK_PASSWORD") return err(400, "WEAK_PASSWORD", "Password must be at least 8 characters");
    return err(400, "INVALID_TOKEN", "This reset link is invalid or has expired");
  }
  return json({ ok: true });
}
