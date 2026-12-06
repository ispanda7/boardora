import { describe, expect, it } from "vitest";
import { filterRoles, initialRoleMenu, roleMenuReducer } from "./role-menu";

describe("roleMenuReducer", () => {
  it("opens and moves with wrap", () => {
    let s = roleMenuReducer(initialRoleMenu(), { type: "open" });
    expect(s.open).toBe(true);
    s = roleMenuReducer(s, { type: "move", delta: 1 });
    expect(s.activeIndex).toBe(1);
    s = roleMenuReducer(s, { type: "end" });
    expect(s.activeIndex).toBe(s.options.length - 1);
    s = roleMenuReducer(s, { type: "move", delta: 1 });
    expect(s.activeIndex).toBe(0);
  });
  it("type-ahead filters", () => {
    expect(filterRoles("ed")).toEqual(["editor"]);
  });
});
