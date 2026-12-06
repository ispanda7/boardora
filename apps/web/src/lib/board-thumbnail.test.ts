import { describe, expect, it } from "vitest";
import { boardThumbnailSvg, docSnippetLines } from "./board-thumbnail";

describe("boardThumbnailSvg", () => {
  it("renders empty placeholder", () => {
    const svg = boardThumbnailSvg([]);
    expect(svg).toContain("<svg");
    expect(svg).toContain("#EAF3FF");
  });
  it("renders rectangles and ellipses from bounds", () => {
    const svg = boardThumbnailSvg([
      { type: "rectangle", x: 0, y: 0, width: 100, height: 50, backgroundColor: "#FFD23F", strokeColor: "#0A0F1C" },
      { type: "ellipse", x: 120, y: 10, width: 40, height: 40, backgroundColor: "#7EB8FF", strokeColor: "#7EB8FF" },
      { type: "text", x: 10, y: 10, width: 40, height: 20, isDeleted: false },
    ]);
    expect(svg).toContain("<rect");
    expect(svg).toContain("<ellipse");
    expect(svg).not.toMatch(/type="text"/);
  });
});

describe("docSnippetLines", () => {
  it("splits sentences", () => {
    expect(docSnippetLines("Hello world. Next line! Third?")).toEqual(["Hello world.", "Next line!", "Third?"]);
  });
});
