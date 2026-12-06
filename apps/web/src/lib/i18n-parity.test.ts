import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import path from "node:path";

/** Every EN key must have a TH key so TH UI never shows raw keys. */
describe("i18n EN/TH key parity", () => {
  it("has matching keys in both locales", () => {
    const src = readFileSync(path.join(__dirname, "i18n.tsx"), "utf8");
    const enBlock = src.match(/en:\s*\{([\s\S]*?)\n\s*\},\s*\n\s*th:/);
    const thBlock = src.match(/th:\s*\{([\s\S]*?)\n\s*\},\s*\n\} as const/);
    expect(enBlock?.[1], "EN block").toBeTruthy();
    expect(thBlock?.[1], "TH block").toBeTruthy();
    const keys = (block: string) =>
      [...block.matchAll(/^\s{4}([A-Za-z_][A-Za-z0-9_]*)\s*:/gm)].map((m) => m[1]!);
    const en = new Set(keys(enBlock![1]!));
    const th = new Set(keys(thBlock![1]!));
    const missingTh = [...en].filter((k) => !th.has(k));
    const missingEn = [...th].filter((k) => !en.has(k));
    expect(missingTh, `TH missing: ${missingTh.join(", ")}`).toEqual([]);
    expect(missingEn, `EN missing: ${missingEn.join(", ")}`).toEqual([]);
    expect(en.size).toBeGreaterThan(50);
  });
});
