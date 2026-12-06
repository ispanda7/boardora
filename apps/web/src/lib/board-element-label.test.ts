import { describe, expect, it } from "vitest";
import { boardElementLabel } from "./board-element-label";

describe("boardElementLabel", () => {
  it("prefers customData.ref_label", () => {
    expect(
      boardElementLabel({
        type: "rectangle",
        customData: { ref_label: "Launch PRD" },
      }),
    ).toBe("Launch PRD");
  });

  it("uses free text positioned inside the card when ref_label is missing", () => {
    const card = {
      id: "el-ac01",
      type: "rectangle",
      x: 0,
      y: 0,
      width: 320,
      height: 196,
      boundElements: [{ id: "el-arrow", type: "arrow" }],
    };
    const title = {
      id: "el-ac01-title",
      type: "text",
      x: 18,
      y: 18,
      text: "AC-01  Package is\nreproducible",
      containerId: null,
    };
    const body = {
      id: "el-ac01-body",
      type: "text",
      x: 18,
      y: 74,
      text: "Frozen revisions must hash\nthe same when rebuilt.",
      containerId: null,
    };
    expect(boardElementLabel(card, [card, title, body])).toBe("AC-01 Package is reproducible");
  });

  it("falls back to element type", () => {
    expect(boardElementLabel({ type: "rectangle" })).toBe("rectangle");
  });

  it("uses own text for text elements", () => {
    expect(boardElementLabel({ type: "text", text: "Hello world" })).toBe("Hello world");
  });
});
