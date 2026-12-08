import { describe, expect, it } from "vitest";
import { packageDefaultName, resolvePackageLabel } from "./packages";

describe("packageDefaultName / resolvePackageLabel", () => {
  it("keeps a meaningful existing name", async () => {
    await expect(
      resolvePackageLabel({ name: "Launch PRD · v3", items: [] }),
    ).resolves.toBe("Launch PRD · v3");
  });

  it("rejects generic Package placeholders", async () => {
    await expect(resolvePackageLabel({ name: "Package", items: [] })).resolves.toBe("Context package");
    await expect(resolvePackageLabel({ name: "Context package", items: [] })).resolves.toBe("Context package");
  });

  it("exports packageDefaultName", () => {
    expect(typeof packageDefaultName).toBe("function");
  });
});
