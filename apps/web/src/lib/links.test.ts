import { describe, expect, it } from "vitest";
import { safeHref } from "./links";
describe("safeHref", () => {
  it("accepts http(s) and adds https when missing", () => {
    expect(safeHref("https://example.com/a")).toBe("https://example.com/a");
    expect(safeHref("example.com")).toBe("https://example.com/");
  });
  it("refuses script and data links and blanks", () => {
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("data:text/html,x")).toBeNull();
    expect(safeHref("  ")).toBeNull();
  });
});
