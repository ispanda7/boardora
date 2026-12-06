/** Simple in-memory sliding window limiter (per process). */

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSec: number };

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function peekRateLimit(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
  const cur = buckets.get(key);
  if (!cur || cur.resetAt <= now) return { ok: true };
  if (cur.count >= limit) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((cur.resetAt - now) / 1000)) };
  }
  return { ok: true };
}

/** Increment the counter; returns whether the request is still allowed after increment. */
export function hitRateLimit(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
  const cur = buckets.get(key);
  if (!cur || cur.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  cur.count += 1;
  if (cur.count > limit) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((cur.resetAt - now) / 1000)) };
  }
  return { ok: true };
}

/** @deprecated prefer peekRateLimit + hitRateLimit; kept for existing unit tests */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): RateLimitResult {
  return hitRateLimit(key, limit, windowMs, now);
}

export function clearRateLimit(key: string): void {
  buckets.delete(key);
}

/** Test helper — clears all buckets. */
export function resetRateLimits(): void {
  buckets.clear();
}
