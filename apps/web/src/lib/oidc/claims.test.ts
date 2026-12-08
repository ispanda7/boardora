import { describe, expect, it } from "vitest";
import { audienceIncludes, isEmailVerified, validateIdTokenClaims } from "./claims";

const base = {
  iss: "http://localhost:8180/realms/boardora",
  aud: "boardora-app",
  exp: Math.floor(Date.now() / 1000) + 3600,
  nonce: "n1",
  sub: "sub-1",
  email: "user@example.com",
  email_verified: true,
};

const expectCfg = {
  issuer: base.iss,
  clientId: "boardora-app",
  nonce: "n1",
};

describe("validateIdTokenClaims", () => {
  it("accepts a valid token", () => {
    expect(validateIdTokenClaims(base, expectCfg)).toEqual({ ok: true });
  });

  it("checks issuer audience nonce exp sub email verified", () => {
    expect(validateIdTokenClaims({ ...base, iss: "x" }, expectCfg)).toEqual({ ok: false, reason: "BAD_ISS" });
    expect(validateIdTokenClaims({ ...base, aud: "other" }, expectCfg)).toEqual({ ok: false, reason: "BAD_AUD" });
    expect(validateIdTokenClaims({ ...base, nonce: "no" }, expectCfg)).toEqual({ ok: false, reason: "BAD_NONCE" });
    expect(validateIdTokenClaims({ ...base, exp: 1 }, expectCfg)).toEqual({ ok: false, reason: "EXPIRED" });
    expect(validateIdTokenClaims({ ...base, sub: undefined }, expectCfg)).toEqual({ ok: false, reason: "MISSING_SUB" });
    expect(validateIdTokenClaims({ ...base, email: "" }, expectCfg)).toEqual({ ok: false, reason: "MISSING_EMAIL" });
    expect(validateIdTokenClaims({ ...base, email_verified: false }, expectCfg)).toEqual({
      ok: false,
      reason: "EMAIL_UNVERIFIED",
    });
  });

  it("accepts aud arrays and string email_verified", () => {
    expect(audienceIncludes(["a", "boardora-app"], "boardora-app")).toBe(true);
    expect(isEmailVerified("true")).toBe(true);
    expect(validateIdTokenClaims({ ...base, aud: ["x", "boardora-app"], email_verified: "true" }, expectCfg)).toEqual({
      ok: true,
    });
  });
});
