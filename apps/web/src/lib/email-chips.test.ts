import { describe, expect, it } from "vitest";
import { appendChipInput, parseEmailChips, validChipEmails } from "./email-chips";

describe("parseEmailChips", () => {
  it("flags invalid and member", () => {
    const chips = parseEmailChips("bad, owner@example.com, ok@example.com", ["owner@example.com"]);
    expect(chips.find((c) => c.value === "bad")?.error).toBe("invalid");
    expect(chips.find((c) => c.value === "owner@example.com")?.error).toBe("member");
    expect(validChipEmails(chips)).toEqual(["ok@example.com"]);
  });
});

describe("appendChipInput", () => {
  it("marks duplicates against current", () => {
    const base = parseEmailChips("a@example.com");
    const next = appendChipInput(base, "a@example.com");
    expect(next.filter((c) => c.value === "a@example.com").some((c) => c.error === "duplicate")).toBe(true);
  });
});
