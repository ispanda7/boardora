import { describe, expect, it } from "vitest";
import { canRequireSso, emptyConfig, emptyMethod, enableBlock, loginOptions } from "./auth-config";

const ready = { ...emptyMethod(), client_id: "abc", has_secret: true, tested: true };

describe("enableBlock", () => {
  it("needs id and stored secret", () => {
    expect(enableBlock(emptyMethod())).toBe("NOT_CONFIGURED");
    expect(enableBlock({ ...emptyMethod(), client_id: "abc" })).toBe("NOT_CONFIGURED");
    expect(enableBlock({ ...emptyMethod(), has_secret: true })).toBe("NOT_CONFIGURED");
  });
  it("needs a passing test of the saved config", () => {
    expect(enableBlock({ ...ready, tested: false })).toBe("NOT_TESTED");
    expect(enableBlock(ready)).toBeNull();
  });
});

describe("loginOptions", () => {
  it("falls back to email when nothing is enabled", () => expect(loginOptions(emptyConfig())).toEqual(["email"]));
  it("lists enabled methods and keeps email as fallback", () => {
    const c = emptyConfig();
    c.methods.google = { ...ready, enabled: true };
    c.methods.saml = { ...ready, enabled: true };
    expect(loginOptions(c)).toEqual(["google", "saml", "email"]);
  });
  it("hides email when SSO is required and a method is on", () => {
    const c = emptyConfig();
    c.methods.github = { ...ready, enabled: true };
    c.sso_required = true;
    expect(loginOptions(c)).toEqual(["github"]);
  });
  it("never locks everyone out: SSO required with no method still shows email", () => {
    const c = emptyConfig();
    c.sso_required = true;
    expect(loginOptions(c)).toEqual(["email"]);
    expect(canRequireSso(c)).toBe(false);
  });
});
