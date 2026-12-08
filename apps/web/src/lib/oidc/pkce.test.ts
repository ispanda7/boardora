import { describe, expect, it } from "vitest";
import {
  openOidcCookie,
  pkceChallengeS256,
  randomNonce,
  randomPkceVerifier,
  randomState,
  safeEqual,
  sealOidcCookie,
} from "./pkce";

describe("pkce helpers", () => {
  it("generates url-safe state/nonce/verifier", () => {
    for (const v of [randomState(), randomNonce(), randomPkceVerifier()]) {
      expect(v.length).toBeGreaterThan(10);
      expect(v).toMatch(/^[A-Za-z0-9_-]+$/);
    }
  });

  it("S256 challenge is base64url of sha256(verifier)", () => {
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    expect(pkceChallengeS256(verifier)).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("safeEqual is constant-time and length-sensitive", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "ab")).toBe(false);
  });
});

describe("oidc flow cookie seal/open", () => {
  const secret = "test-session-secret-not-for-prod";
  const payload = {
    state: "st",
    nonce: "nn",
    verifier: "vv",
    workspaceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    next: "/workspaces",
    exp: Date.now() + 60_000,
  };

  it("round-trips", () => {
    const token = sealOidcCookie(payload, secret);
    expect(openOidcCookie(token, secret)).toEqual(payload);
  });

  it("rejects tampering and expiry", () => {
    const token = sealOidcCookie(payload, secret);
    expect(openOidcCookie(token.slice(0, -2) + "aa", secret)).toBeNull();
    expect(openOidcCookie(token, "other-secret")).toBeNull();
    const expired = sealOidcCookie({ ...payload, exp: Date.now() - 1 }, secret);
    expect(openOidcCookie(expired, secret)).toBeNull();
  });
});
