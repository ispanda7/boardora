import { describe, expect, it } from "vitest";
import { can, lostCapabilities, roleChangeBlock } from "./permissions";

describe("can", () => {
  it("viewer only views; sender sends but cannot edit; editor edits but cannot send", () => {
    expect(can("viewer", "edit")).toBe(false);
    expect(can("viewer", "send")).toBe(false);
    expect(can("sender", "send")).toBe(true);
    expect(can("sender", "edit")).toBe(false);
    expect(can("editor", "edit")).toBe(true);
    expect(can("editor", "send")).toBe(false);
  });
  it("only owner manages members", () => {
    expect(can("owner", "manage_members")).toBe(true);
    for (const r of ["editor", "viewer", "sender", "agent"] as const) expect(can(r, "manage_members")).toBe(false);
  });
});

describe("lostCapabilities", () => {
  it("flags a degradation", () => {
    expect(lostCapabilities("editor", "viewer")).toEqual(["edit"]);
    expect(lostCapabilities("sender", "editor").sort()).toEqual(["send"]);
  });
  it("is empty for an upgrade or same role", () => {
    expect(lostCapabilities("viewer", "editor")).toEqual([]);
    expect(lostCapabilities("editor", "editor")).toEqual([]);
  });
});

describe("roleChangeBlock", () => {
  it("blocks non-owners", () => expect(roleChangeBlock("editor", "viewer", false)).toBe("NOT_ALLOWED"));
  it("blocks changing an owner", () => expect(roleChangeBlock("owner", "owner", true)).toBe("SELF_OWNER"));
  it("allows an owner to change others", () => expect(roleChangeBlock("owner", "viewer", false)).toBeNull());
});
