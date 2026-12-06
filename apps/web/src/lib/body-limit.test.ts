import { describe, expect, it } from "vitest";
import { MAX_JSON_BODY_BYTES, parseJsonText, readTextLimited } from "./body-limit";

describe("body limit", () => {
  it("rejects oversized Content-Length", async () => {
    const req = new Request("http://localhost/x", {
      method: "PUT",
      headers: { "content-length": String(MAX_JSON_BODY_BYTES + 1) },
      body: "x",
    });
    const r = await readTextLimited(req);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(413);
  });

  it("parses valid JSON under the cap", async () => {
    const req = new Request("http://localhost/x", {
      method: "PUT",
      body: JSON.stringify({ a: 1 }),
    });
    const r = await readTextLimited(req);
    expect(r.ok).toBe(true);
    if (r.ok) expect(parseJsonText<{ a: number }>(r.text)).toEqual({ a: 1 });
  });
});
