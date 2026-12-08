import { describe, expect, it } from "vitest";
import { bearerToken, generatePat, generateResetToken, looksLikePat, sha256Hex } from "./token-hash";

describe("token hashing", () => {
  it("generates bdr_ + 64 hex chars, with sha256 hex hash and 10-char prefix", () => {
    const { token, hash, prefix } = generatePat();
    expect(token).toMatch(/^bdr_[0-9a-f]{64}$/);
    expect(looksLikePat(token)).toBe(true);
    expect(prefix).toBe(token.slice(0, 10));
    expect(prefix).toHaveLength(10);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(token);
  });

  it("round-trips: hashing the plaintext reproduces the stored hash", () => {
    const { token, hash } = generatePat();
    expect(sha256Hex(token)).toBe(hash);
    expect(sha256Hex(token + "x")).not.toBe(hash);
  });

  it("is deterministic and known-answer correct", () => {
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("produces unique tokens", () => {
    expect(generatePat().token).not.toBe(generatePat().token);
    expect(generateResetToken().token).not.toBe(generateResetToken().token);
  });

  it("reset tokens are 64 hex with matching hash", () => {
    const { token, hash } = generateResetToken();
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256Hex(token)).toBe(hash);
  });

  it("rejects malformed PATs", () => {
    expect(looksLikePat("bdr_short")).toBe(false);
    expect(looksLikePat("xxx_" + "a".repeat(64))).toBe(false);
    expect(looksLikePat("bdr_" + "g".repeat(64))).toBe(false);
  });
});

describe("bearerToken", () => {
  const req = (h?: string) => new Request("http://x.test/", { headers: h ? { authorization: h } : {} });
  it("extracts the token", () => {
    expect(bearerToken(req("Bearer abc123"))).toBe("abc123");
    expect(bearerToken(req("bearer abc123"))).toBe("abc123");
  });
  it("returns null when absent or not Bearer", () => {
    expect(bearerToken(req())).toBeNull();
    expect(bearerToken(req("Basic abc"))).toBeNull();
    expect(bearerToken(req("Bearer"))).toBeNull();
    expect(bearerToken(req("Bearer a b"))).toBeNull();
  });
});