import { describe, expect, it } from "vitest";
import { reconcileElements, reconcileFromYMap, shouldKeepRemote } from "./collab-reconcile";

describe("reconcileElements", () => {
  it("keeps higher version", () => {
    expect(shouldKeepRemote({ id: "a", version: 1, versionNonce: 9 }, { id: "a", version: 2, versionNonce: 0 })).toBe(
      true,
    );
    expect(shouldKeepRemote({ id: "a", version: 3 }, { id: "a", version: 2 })).toBe(false);
  });

  it("ties break on versionNonce", () => {
    expect(
      shouldKeepRemote({ id: "a", version: 1, versionNonce: 1 }, { id: "a", version: 1, versionNonce: 2 }),
    ).toBe(true);
    expect(
      shouldKeepRemote({ id: "a", version: 1, versionNonce: 5 }, { id: "a", version: 1, versionNonce: 2 }),
    ).toBe(false);
  });

  it("merges by id", () => {
    const out = reconcileElements(
      [
        { id: "a", version: 1, text: "local" },
        { id: "b", version: 5, text: "keep" },
      ],
      [
        { id: "a", version: 2, text: "remote" },
        { id: "c", version: 1, text: "new" },
        { id: "b", version: 4, text: "stale" },
      ],
    );
    const byId = Object.fromEntries(out.map((e) => [e.id, e]));
    expect(byId.a?.text).toBe("remote");
    expect(byId.b?.text).toBe("keep");
    expect(byId.c?.text).toBe("new");
  });

  it("reconcileFromYMap parses JSON entries", () => {
    const out = reconcileFromYMap([{ id: "x", version: 1 }], [
      ["x", JSON.stringify({ id: "x", version: 3, ok: true })],
      ["y", JSON.stringify({ id: "y", version: 1 })],
    ]);
    expect(out.find((e) => e.id === "x")?.version).toBe(3);
    expect(out.find((e) => e.id === "y")).toBeTruthy();
  });
});
