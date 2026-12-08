import { describe, expect, it } from "vitest";
import { decideIdentityLink } from "./link";

const none = {
  identityUserId: null,
  emailUserId: null,
  ssoSignupAllowed: false,
  hasPendingInvite: false,
  isMember: false,
};

describe("decideIdentityLink", () => {
  it("logs in when identity exists", () => {
    expect(decideIdentityLink({ ...none, identityUserId: "u1", isMember: true })).toEqual({
      action: "login",
      userId: "u1",
    });
  });

  it("links when verified email matches an existing user", () => {
    expect(decideIdentityLink({ ...none, emailUserId: "u2", isMember: true })).toEqual({
      action: "link",
      userId: "u2",
    });
  });

  it("creates when signup allowed or invite pending", () => {
    expect(decideIdentityLink({ ...none, ssoSignupAllowed: true })).toEqual({ action: "create" });
    expect(decideIdentityLink({ ...none, hasPendingInvite: true })).toEqual({ action: "create" });
  });

  it("denies when no identity, no email user, no invite, no signup", () => {
    expect(decideIdentityLink(none)).toEqual({ action: "deny", reason: "NEED_INVITE" });
  });

  it("denies when identity and email point at different users", () => {
    expect(decideIdentityLink({ ...none, identityUserId: "u1", emailUserId: "u2" })).toEqual({
      action: "deny",
      reason: "IDENTITY_EMAIL_MISMATCH",
    });
  });
});
