import { describe, expect, it } from "vitest";
import { extractOutline, extractRequirementBlocks } from "./doc-outline";

describe("extractOutline", () => {
  it("pulls headings with object_ids", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 1, object_id: "00000000-0000-4000-8000-000000000001" }, content: [{ type: "text", text: "Goal" }] },
        { type: "paragraph", attrs: { object_id: "00000000-0000-4000-8000-000000000002" }, content: [{ type: "text", text: "x" }] },
        { type: "heading", attrs: { level: 2, object_id: "00000000-0000-4000-8000-000000000003" }, content: [{ type: "text", text: "AC" }] },
      ],
    };
    expect(extractOutline(doc)).toEqual([
      { id: "00000000-0000-4000-8000-000000000001", level: 1, text: "Goal" },
      { id: "00000000-0000-4000-8000-000000000003", level: 2, text: "AC" },
    ]);
  });
});

describe("extractRequirementBlocks", () => {
  it("finds paragraphs that contain reference nodes", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          attrs: { object_id: "00000000-0000-4000-8000-000000000010" },
          content: [
            { type: "text", text: "AC-01 " },
            { type: "reference", attrs: { ref_type: "board", ref_id: "00000000-0000-4000-8000-000000000099" } },
          ],
        },
      ],
    };
    const reqs = extractRequirementBlocks(doc);
    expect(reqs).toHaveLength(1);
    expect(reqs[0]!.refType).toBe("board");
    expect(reqs[0]!.onBoard).toBe(true);
    expect(reqs[0]!.label).toContain("AC-01");
  });
});
