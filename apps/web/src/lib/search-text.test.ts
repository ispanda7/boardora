import { describe, expect, it } from "vitest";
import { boardSearchText, docSearchText, escapeLike, highlightSnippet } from "./search-text";

describe("search text", () => {
  it("collects board name and non-deleted element text", () => {
    const t = boardSearchText("Idea board", {
      elements: [
        { type: "text", text: "Launch plan" },
        { type: "frame", name: "Frame A" },
        { type: "text", text: "deleted", isDeleted: true },
        { type: "rectangle" },
      ],
    });
    expect(t).toBe("Idea board Launch plan Frame A");
  });

  it("collects doc title and nested text", () => {
    const t = docSearchText("PRD", {
      type: "doc",
      content: [
        { type: "heading", content: [{ type: "text", text: "Goal" }] },
        { type: "paragraph", content: [{ type: "text", text: "Ship it" }] },
      ],
    });
    expect(t).toBe("PRD Goal Ship it");
  });

  it("escapes LIKE wildcards", () => {
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
  });

  it("builds a snippet around the match", () => {
    const text = "x".repeat(100) + " needle " + "y".repeat(100);
    const s = highlightSnippet(text, "needle")!;
    expect(s).toContain("needle");
    expect(s.length).toBeLessThanOrEqual(84);
    expect(highlightSnippet("short text", "zzz")).toBe("short text");
    expect(highlightSnippet(null, "a")).toBeNull();
  });
});