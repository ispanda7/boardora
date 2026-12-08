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
  it("lists enabled OIDC and keeps email as fallback", () => {
    const c = emptyConfig();
    c.methods.oidc = { ...ready, enabled: true };
    expect(loginOptions(c)).toEqual(["oidc", "email"]);
  });
  it("hides email when SSO is required and OIDC is on", () => {
    const c = emptyConfig();
    c.methods.oidc = { ...ready, enabled: true };
    c.sso_required = true;
    expect(loginOptions(c)).toEqual(["oidc"]);
  });
  it("never locks everyone out: SSO required with no method still shows email", () => {
    const c = emptyConfig();
    c.sso_required = true;
    expect(loginOptions(c)).toEqual(["email"]);
    expect(canRequireSso(c)).toBe(false);
  });
});
