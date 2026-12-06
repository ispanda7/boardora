import { describe, expect, it } from "vitest";
import { isEmptyScene, templateElements } from "./board-templates";
import { objectIdOf } from "./object-ids";

const pad = (n: number) => String(n).padStart(12, "0");
let n = 0;
const gen = () => `00000000-0000-4000-8000-${pad(++n)}`;

describe("isEmptyScene", () => {
  it("treats missing and deleted-only scenes as empty", () => {
    expect(isEmptyScene([])).toBe(true);
    expect(isEmptyScene([{ isDeleted: true }])).toBe(true);
    expect(isEmptyScene([{ isDeleted: false }])).toBe(false);
  });
});

describe("templateElements", () => {
  it("blank inserts nothing", () => {
    n = 0;
    expect(templateElements("blank", gen)).toEqual([]);
  });

  it("problem/flow/prd insert elements with unique object_ids", () => {
    for (const kind of ["problem", "flow", "prd"] as const) {
      n = 0;
      const els = templateElements(kind, gen);
      expect(els.length).toBeGreaterThan(0);
      const ids = els.map((e) => objectIdOf(e as never));
      expect(ids.every(Boolean)).toBe(true);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});
