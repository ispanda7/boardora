import { describe, expect, it } from "vitest";
import { checkWorkspaceName, inviteExpiry, inviteStatus, parseEmails } from "./workspace";

describe("checkWorkspaceName", () => {
  it("accepts 3–50 characters after trimming", () => {
    expect(checkWorkspaceName("  abc  ", [])).toBeNull();
    expect(checkWorkspaceName("x".repeat(50), [])).toBeNull();
  });
  it("rejects too short and too long", () => {
    expect(checkWorkspaceName("ab", [])).toBe("NAME_LENGTH");
    expect(checkWorkspaceName("   ab   ", [])).toBe("NAME_LENGTH");
    expect(checkWorkspaceName("x".repeat(51), [])).toBe("NAME_LENGTH");
  });
  it("rejects a name already used, ignoring case and spaces", () => {
    expect(checkWorkspaceName("Design Team", ["design team "])).toBe("NAME_TAKEN");
  });
});

describe("parseEmails", () => {
  it("splits on commas, semicolons, spaces and new lines", () => {
    const r = parseEmails("a@example.com, b@example.com;c@example.com\nd@example.com e@example.com");
    expect(r.valid).toHaveLength(5);
  });
  it("lower-cases, de-duplicates and reports invalid entries", () => {
    const r = parseEmails("A@Example.com a@example.com nope b@x");
    expect(r.valid).toEqual(["a@example.com"]);
    expect(r.duplicates).toEqual(["a@example.com"]);
    expect(r.invalid).toEqual(["nope", "b@x"]);
  });
  it("flags more than 50 addresses in one batch", () => {
    const many = Array.from({ length: 51 }, (_, i) => `u${i}@example.com`).join(",");
    expect(parseEmails(many).tooMany).toBe(true);
    expect(parseEmails("a@example.com").tooMany).toBe(false);
  });
});

describe("inviteStatus", () => {
  const now = Date.parse("2026-12-05T00:00:00Z");
  it("is joined once joined, even if the link has expired", () => {
    expect(inviteStatus({ joined_at: "2026-12-01T00:00:00Z", invite_expires_at: "2026-12-02T00:00:00Z" }, now)).toBe("joined");
  });
  it("expires after the 7-day TTL", () => {
    const issued = Date.parse("2026-11-28T00:00:00Z");
    expect(inviteStatus({ joined_at: null, invite_expires_at: inviteExpiry(issued) }, now)).toBe("expired");
    expect(inviteStatus({ joined_at: null, invite_expires_at: inviteExpiry(now) }, now)).toBe("pending");
  });
});
