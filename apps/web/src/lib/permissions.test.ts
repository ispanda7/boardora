import { describe, expect, it } from "vitest";
import { ALL_CAPABILITIES, can, CAPS, lostCapabilities, roleChangeBlock, type Capability } from "./permissions";
import { ROLE_ORDER, type MemberRole } from "./workspace";

const ROLES: MemberRole[] = [...ROLE_ORDER];

const EXPECTED: Record<MemberRole, Capability[]> = {
  owner: ["view", "edit", "comment", "send", "manage_members", "manage_settings", "transfer_ownership"],
  admin: ["view", "edit", "comment", "send", "manage_members"],
  editor: ["view", "edit", "comment"],
  commenter: ["view", "comment"],
  viewer: ["view"],
  sender: ["view", "send"],
  agent: ["view", "edit", "comment"],
};

describe("can — every role × action", () => {
  for (const role of ROLES) {
    for (const cap of ALL_CAPABILITIES) {
      const want = EXPECTED[role].includes(cap);
      it(`${role} ${want ? "can" : "cannot"} ${cap}`, () => {
        expect(can(role, cap)).toBe(want);
      });
    }
  }

  it("CAPS matches EXPECTED for every role", () => {
    for (const role of ROLES) {
      expect([...CAPS[role]].sort()).toEqual([...EXPECTED[role]].sort());
    }
  });
});

describe("lostCapabilities", () => {
  it("flags a degradation", () => {
    expect(lostCapabilities("editor", "viewer").sort()).toEqual(["comment", "edit"].sort());
    expect(lostCapabilities("sender", "editor")).toEqual(["send"]);
    expect(lostCapabilities("admin", "editor").sort()).toEqual(["manage_members", "send"].sort());
  });
  it("is empty for an upgrade or same role", () => {
    expect(lostCapabilities("viewer", "editor")).toEqual([]);
    expect(lostCapabilities("editor", "editor")).toEqual([]);
    expect(lostCapabilities("commenter", "editor")).toEqual([]);
  });
});

describe("roleChangeBlock", () => {
  it("blocks non-managers", () => {
    expect(roleChangeBlock("editor", "viewer", false)).toBe("NOT_ALLOWED");
    expect(roleChangeBlock("commenter", "viewer", false)).toBe("NOT_ALLOWED");
  });
  it("allows admin to change non-owners", () => {
    expect(roleChangeBlock("admin", "viewer", false)).toBeNull();
    expect(roleChangeBlock("admin", "editor", false)).toBeNull();
  });
  it("blocks changing an owner via role menu", () => {
    expect(roleChangeBlock("owner", "owner", true)).toBe("SELF_OWNER");
    expect(roleChangeBlock("owner", "owner", false)).toBe("OWNER_TARGET");
    expect(roleChangeBlock("admin", "owner", false)).toBe("OWNER_TARGET");
  });
  it("allows an owner to change others", () => {
    expect(roleChangeBlock("owner", "viewer", false)).toBeNull();
    expect(roleChangeBlock("owner", "admin", false)).toBeNull();
  });
});
