import { describe, expect, it } from "vitest";
import { ensureObjectIds, objectIdOf } from "./object-ids";

let n = 0;
const gen = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

describe("ensureObjectIds", () => {
  it("adds a UUID to elements without one and keeps other customData", () => {
    const out = ensureObjectIds([{ id: "a", customData: { color: "x" } }, { id: "b" }], gen);
    expect(objectIdOf(out[0]!)).toMatch(/^0000/);
    expect(out[0]!.customData!.color).toBe("x");
    expect(objectIdOf(out[1]!)).not.toBe(objectIdOf(out[0]!));
  });
  it("returns the same array when nothing changes", () => {
    const first = ensureObjectIds([{ id: "a" }], gen);
    expect(ensureObjectIds(first, gen)).toBe(first);
  });
  it("gives a duplicate its own id (copy/paste)", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const out = ensureObjectIds([{ id: "a", customData: { object_id: id } }, { id: "b", customData: { object_id: id } }], gen);
    expect(objectIdOf(out[0]!)).toBe(id);
    expect(objectIdOf(out[1]!)).not.toBe(id);
  });
  it("replaces a non-UUID value", () => {
    const out = ensureObjectIds([{ id: "a", customData: { object_id: "obj-123" } }], gen);
    expect(objectIdOf(out[0]!)).not.toBeNull();
  });
  it("does not mint ids for deleted elements that never had one", () => {
    const e = { id: "a", isDeleted: true };
    expect(ensureObjectIds([e], gen)[0]).toBe(e);
  });
});
