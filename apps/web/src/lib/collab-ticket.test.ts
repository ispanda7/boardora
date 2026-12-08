import { describe, expect, it } from "vitest";
import {
  collabConnectionReadOnly,
  collabDocName,
  parseCollabDocName,
  signCollabTicket,
  verifyCollabTicket,
} from "./collab-ticket";
import type { MemberRole } from "./workspace";

describe("collab ticket", () => {
  const secret = "test-secret-not-for-prod";

  it("signs and verifies a short-lived ticket", () => {
    const ticket = signCollabTicket(secret, {
      doc: "doc:eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      uid: "11111111-1111-4111-8111-111111111111",
      email: "owner@example.com",
      name: "owner",
      ro: 0,
    });
    const payload = verifyCollabTicket(secret, ticket);
    expect(payload?.doc).toBe("doc:eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee");
    expect(payload?.ro).toBe(0);
    expect(payload?.email).toBe("owner@example.com");
  });

  it("rejects tampered or expired tickets", () => {
    const ticket = signCollabTicket(secret, {
      doc: "board:dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      uid: "u",
      email: "a@b.c",
      name: "a",
      ro: 1,
      exp: Date.now() - 1000,
    });
    expect(verifyCollabTicket(secret, ticket)).toBeNull();
    const good = signCollabTicket(secret, {
      doc: "board:dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      uid: "u",
      email: "a@b.c",
      name: "a",
      ro: 1,
    });
    expect(verifyCollabTicket(secret, good + "x")).toBeNull();
    expect(verifyCollabTicket("other", good)).toBeNull();
  });

  it("parses doc names", () => {
    expect(parseCollabDocName("doc:eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee")?.kind).toBe("doc");
    expect(parseCollabDocName("board:dddddddd-dddd-4ddd-8ddd-dddddddddddd")?.id).toBe(
      "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    );
    expect(parseCollabDocName("nope")).toBeNull();
    expect(collabDocName("doc", "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee")).toBe(
      "doc:eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
    );
  });
});

describe("collabConnectionReadOnly", () => {
  const cases: Array<[MemberRole, boolean]> = [
    ["owner", false],
    ["admin", false],
    ["editor", false],
    ["agent", false],
    ["commenter", true],
    ["viewer", true],
    ["sender", true],
  ];
  for (const [role, ro] of cases) {
    it(`${role} → readOnly=${ro}`, () => {
      expect(collabConnectionReadOnly(role)).toBe(ro);
    });
  }
});
