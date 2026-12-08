import { describe, expect, it } from "vitest";
import { docPreviewBlocks, liveElementCount } from "./doc-preview";

const p = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });

describe("docPreviewBlocks", () => {
  it("flattens headings, paragraphs, lists and tables", () => {
    const blocks = docPreviewBlocks({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Title" }] },
        p("Hello"),
        { type: "bulletList", content: [{ type: "listItem", content: [p("one")] }] },
        {
          type: "table",
          content: [{ type: "tableRow", content: [{ type: "tableCell", content: [p("a")] }, { type: "tableCell", content: [p("b")] }] }],
        },
      ],
    });
    expect(blocks.map((b) => [b.kind, b.text])).toEqual([
      ["heading", "Title"],
      ["text", "Hello"],
      ["item", "one"],
      ["table-row", "a | b"],
    ]);
  });

  it("skips empty paragraphs, caps output and survives bad input", () => {
    expect(docPreviewBlocks({ type: "doc", content: [p("  ")] })).toEqual([]);
    expect(docPreviewBlocks(null)).toEqual([]);
    const many = { type: "doc", content: Array.from({ length: 200 }, () => p("x")) };
    expect(docPreviewBlocks(many)).toHaveLength(80);
  });
});

describe("liveElementCount", () => {
  it("ignores deleted elements", () => {
    expect(liveElementCount([{ id: "a" }, { id: "b", isDeleted: true }])).toBe(1);
    expect(liveElementCount(undefined)).toBe(0);
  });
});
