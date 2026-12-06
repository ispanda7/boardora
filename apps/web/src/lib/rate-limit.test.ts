import { describe, expect, it } from "vitest";
import { hitRateLimit, peekRateLimit, resetRateLimits } from "./rate-limit";

describe("rate limit", () => {
  it("allows up to the limit then blocks on further hits", () => {
    resetRateLimits();
    const key = "login:1.1.1.1:a@example.com";
    const now = 1_000_000;
    for (let i = 0; i < 10; i++) {
      expect(hitRateLimit(key, 10, 300_000, now).ok).toBe(true);
    }
    expect(peekRateLimit(key, 10, 300_000, now).ok).toBe(false);
    const blocked = hitRateLimit(key, 10, 300_000, now);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });

  it("resets after the window", () => {
    resetRateLimits();
    const key = "login:2.2.2.2:b@example.com";
    const now = 2_000_000;
    expect(hitRateLimit(key, 2, 60_000, now).ok).toBe(true);
    expect(hitRateLimit(key, 2, 60_000, now).ok).toBe(true);
    expect(hitRateLimit(key, 2, 60_000, now).ok).toBe(false);
    expect(hitRateLimit(key, 2, 60_000, now + 60_001).ok).toBe(true);
  });
});
