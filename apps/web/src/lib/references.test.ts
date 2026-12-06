import { describe, expect, it } from "vitest";
import { formatRef, hrefFor, matchTargets, parseRefs } from "./references";

const ID = "6f1c2a4e-8b3d-4c5e-9a7f-0123456789ab";

describe("parseRefs", () => {
  it("finds references with their position", () => {
    const text = `See diagram [board:${ID}] and [doc:${ID.replace("6f1c", "7f1c")}].`;
    const r = parseRefs(text);
    expect(r.map((x) => x.type)).toEqual(["board", "doc"]);
    expect(text.slice(r[0]!.index, r[0]!.index + r[0]!.length)).toBe(`[board:${ID}]`);
  });
  it("ignores malformed or unknown tokens", () => {
    expect(parseRefs("[board:obj-123] [image:" + ID + "] [board:" + ID)).toEqual([]);
  });
  it("is case-insensitive on the id and normalises to lower case", () => {
    expect(parseRefs(`[BOARD:${ID.toUpperCase()}]`)[0]).toMatchObject({ type: "board", object_id: ID });
  });
});

describe("formatRef", () => {
  it("round-trips", () => {
    const text = formatRef({ type: "doc", object_id: ID });
    expect(parseRefs(text)[0]).toMatchObject({ type: "doc", object_id: ID });
  });
});

describe("hrefFor", () => {
  it("points at the container and carries the focus id", () => {
    expect(hrefFor("w1", "board", "b1", ID)).toBe(`/workspaces/w1/boards/b1?focus=${ID}`);
    expect(hrefFor("w1", "doc", "d1", ID)).toBe(`/workspaces/w1/docs/d1?focus=${ID}`);
  });
});

describe("matchTargets", () => {
  const ts = [{ label: "Login box", container: "Sprint map" }, { label: "Intro", container: "Spec notes" }];
  it("needs every word and ignores case", () => {
    expect(matchTargets(ts, "login sprint")).toHaveLength(1);
    expect(matchTargets(ts, "login spec")).toHaveLength(0);
  });
  it("returns everything for an empty query", () => expect(matchTargets(ts, "  ")).toHaveLength(2));
});
