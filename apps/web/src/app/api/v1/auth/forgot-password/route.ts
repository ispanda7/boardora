import { err, json, readJson } from "@/lib/http";
import { hitRateLimit } from "@/lib/rate-limit";
import { requestPasswordReset } from "@/lib/server/password-reset";

function clientIp(req: Request): string {
  const xf = req.headers.get("x-forwarded-for");
  if (xf) return xf.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") || "local";
}

/** Public. Always `{ ok: true }` so the response never reveals whether an account exists. */
export async function POST(req: Request) {
  const body = await readJson<{ email?: unknown }>(req);
  if (!body || typeof body.email !== "string" || body.email.length > 320) return err(400, "BAD_REQUEST");
  const limited = hitRateLimit(`forgot:${clientIp(req)}`, 5, 15 * 60_000);
  if (!limited.ok) return err(429, "RATE_LIMITED", "Too many requests. Try again later.");
  try {
    await requestPasswordReset(body.email);
  } catch (e) {
    // Swallow: failures (mail down etc.) must not leak existence either.
    console.error("[forgot-password] failed", (e as Error).message);
  }
  return json({ ok: true });
}
