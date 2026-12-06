import { describe, expect, it } from "vitest";
import { linkedBadgeViewportPos, sceneCoordsToViewportCoords } from "./viewport-coords";

describe("sceneCoordsToViewportCoords", () => {
  it("projects with scroll and zoom", () => {
    expect(
      sceneCoordsToViewportCoords(
        { sceneX: 100, sceneY: 200 },
        { zoom: 2, scrollX: -10, scrollY: -20, offsetLeft: 5, offsetTop: 7 },
      ),
    ).toEqual({ x: (100 - 10) * 2 + 5, y: (200 - 20) * 2 + 7 });
  });

  it("accepts branded zoom object", () => {
    expect(
      sceneCoordsToViewportCoords(
        { sceneX: 0, sceneY: 0 },
        { zoom: { value: 1.5 as never }, scrollX: 0, scrollY: 0 },
      ),
    ).toEqual({ x: 0, y: 0 });
  });
});

describe("linkedBadgeViewportPos", () => {
  it("anchors near bottom-left of the card", () => {
    const pos = linkedBadgeViewportPos(
      { x: 650, y: 230, width: 260, height: 160 },
      { zoom: 1, scrollX: 0, scrollY: 0 },
    );
    expect(pos).toEqual({ x: 662, y: 380 });
  });
});
