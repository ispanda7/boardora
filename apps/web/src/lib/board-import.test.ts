import { describe, expect, it } from "vitest";
import { normalizeImportedBoard } from "./board-import";
import { objectIdOf } from "./object-ids";

let n = 0;
const nid = () => `aaaaaaaa-aaaa-4aaa-8aaa-${String(++n).padStart(12, "0")}`;

describe("normalizeImportedBoard", () => {
  it("accepts an .excalidraw file and mints object_ids, keeping only the background colour", () => {
    const r = normalizeImportedBoard(
      {
        type: "excalidraw",
        elements: [{ id: "a", type: "rectangle" }, { id: "b", type: "text", text: "hi" }],
        appState: { viewBackgroundColor: "#fff", collaborators: { x: 1 } },
      },
      nid,
    )!;
    expect(r.scene.appState).toEqual({ viewBackgroundColor: "#fff" });
    const ids = r.scene.elements.map((e) => objectIdOf(e as never));
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(2);
  });

  it("accepts { name, scene } and replaces existing object_ids (no ref stealing)", () => {
    const old = "11111111-1111-4111-8111-111111111111";
    const r = normalizeImportedBoard(
      { name: "  My board  ", scene: { elements: [{ id: "a", type: "rectangle", customData: { object_id: old, keep: 1 } }] } },
      nid,
    )!;
    expect(r.name).toBe("My board");
    const el = r.scene.elements[0] as { customData: { object_id: string; keep: number } };
    expect(el.customData.object_id).not.toBe(old);
    expect(el.customData.keep).toBe(1);
  });

  it("rejects invalid payloads", () => {
    expect(normalizeImportedBoard(null)).toBeNull();
    expect(normalizeImportedBoard({ elements: "x" })).toBeNull();
    expect(normalizeImportedBoard({ elements: [{ type: "rectangle" }] })).toBeNull();
  });
});