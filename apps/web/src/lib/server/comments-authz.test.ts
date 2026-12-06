import { describe, expect, it } from "vitest";
import { canDeleteComment } from "./comments";

describe("canDeleteComment", () => {
  it("allows the comment author", () => {
    expect(canDeleteComment("author-1", "author-1", "editor")).toBe(true);
    expect(canDeleteComment("author-1", "author-1", "viewer")).toBe(true);
  });

  it("allows the workspace owner even if not the author", () => {
    expect(canDeleteComment("author-1", "owner-1", "owner")).toBe(true);
  });

  it("denies other non-owner members", () => {
    expect(canDeleteComment("author-1", "other", "editor")).toBe(false);
    expect(canDeleteComment("author-1", "other", "viewer")).toBe(false);
    expect(canDeleteComment("author-1", "other", "sender")).toBe(false);
  });
});
