import { describe, expect, it } from "vitest";
import { DOC_TEMPLATE_IDS, docTemplate, isDocTemplateId } from "./doc-templates";

describe("doc templates", () => {
  it("every template is a doc with unique object_ids on all blocks", () => {
    for (const id of DOC_TEMPLATE_IDS) {
      const t = docTemplate(id);
      expect(t.content.type).toBe("doc");
      const ids: string[] = [];
      const walk = (x: { attrs?: Record<string, unknown> | null; content?: unknown[] }) => {
        if (typeof x.attrs?.object_id === "string") ids.push(x.attrs.object_id);
        for (const c of (x.content ?? []) as (typeof x)[]) walk(c);
      };
      walk(t.content as never);
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("validates ids", () => {
    expect(isDocTemplateId("prd")).toBe(true);
    expect(isDocTemplateId("nope")).toBe(false);
    expect(isDocTemplateId(undefined)).toBe(false);
  });
});