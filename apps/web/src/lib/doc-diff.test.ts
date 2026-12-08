import { describe, expect, it } from "vitest";
import { diffDocs, docBlocks } from "./doc-diff";

const p = (id: string, text: string) => ({
  type: "paragraph",
  attrs: { object_id: id },
  content: text ? [{ type: "text", text }] : [],
});
const doc = (...c: unknown[]) => ({ type: "doc", content: c });

describe("diffDocs", () => {
  it("reports added, removed and changed blocks by object_id", () => {
    const a = doc(p("1", "keep"), p("2", "old text"), p("3", "gone"));
    const b = doc(p("1", "keep"), p("2", "new text"), p("4", "fresh"));
    expect(diffDocs(a, b)).toEqual({
      added: [{ id: "4", text: "fresh" }],
      removed: [{ id: "3", text: "gone" }],
      changed: [{ id: "2", from: "old text", to: "new text" }],
    });
  });

  it("returns empty diff for identical docs", () => {
    const a = doc(p("1", "same"));
    expect(diffDocs(a, structuredClone(a))).toEqual({ added: [], removed: [], changed: [] });
  });

  it("ignores empty paragraphs and blocks without object_id", () => {
    const a = doc(p("1", ""), { type: "paragraph", content: [{ type: "text", text: "no id" }] });
    expect(docBlocks(a).size).toBe(0);
  });

  it("does not double count text of nested identified blocks", () => {
    const list = {
      type: "bulletList",
      content: [{ type: "listItem", attrs: { object_id: "li" }, content: [p("pp", "item text")] }],
    };
    const blocks = docBlocks(doc(list));
    expect(blocks.get("pp")).toBe("item text");
    expect(blocks.has("li")).toBe(false); // listItem has no own text of its own
  });

  it("treats a moved block with the same text as unchanged", () => {
    const a = doc(p("1", "a"), p("2", "b"));
    const b = doc(p("2", "b"), p("1", "a"));
    expect(diffDocs(a, b)).toEqual({ added: [], removed: [], changed: [] });
  });
});