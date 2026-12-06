import { describe, expect, it } from "vitest";
import { avatarColor, avatarInitials, workspaceMonogram } from "./avatar-color";

describe("avatarColor", () => {
  it("is deterministic", () => {
    expect(avatarColor("owner@example.com")).toBe(avatarColor("owner@example.com"));
  });
  it("varies by seed", () => {
    expect(avatarColor("a@example.com")).not.toBe(avatarColor("b@example.com"));
  });
});

describe("avatarInitials", () => {
  it("uses two letters from email local part", () => {
    expect(avatarInitials("owner@example.com")).toBe("OW");
  });
  it("uses first letters of words", () => {
    expect(avatarInitials("Design Team")).toBe("DT");
  });
});

describe("workspaceMonogram", () => {
  it("uses initials", () => {
    expect(workspaceMonogram("Design team")).toBe("DT");
  });
});
