import { describe, expect, it } from "vitest";
import { summarizeCspReport } from "./csp-report";

describe("summarizeCspReport", () => {
  it("keeps only directive, blocked host and document path", () => {
    const line = summarizeCspReport(
      JSON.stringify({
        "csp-report": {
          "violated-directive": "img-src",
          "blocked-uri": "https://cdn.example.com/path/secret.png?token=abc",
          "document-uri": "http://localhost:3100/workspaces/123?email=a@b.c#frag",
        },
      }),
    )!;
    expect(line).toBe("[csp-report] directive=img-src blocked=cdn.example.com page=/workspaces/123");
    expect(line).not.toContain("token");
    expect(line).not.toContain("email");
  });

  it("handles keyword blocked-uri and the Reporting API shape", () => {
    expect(
      summarizeCspReport(JSON.stringify({ "csp-report": { "violated-directive": "script-src", "blocked-uri": "inline" } })),
    ).toContain("blocked=inline");
    const line = summarizeCspReport(
      JSON.stringify([
        {
          type: "csp-violation",
          body: { effectiveDirective: "font-src", blockedURL: "https://f.example.org/a.woff", documentURL: "https://app.test/x?y=1" },
        },
      ]),
    );
    expect(line).toBe("[csp-report] directive=font-src blocked=f.example.org page=/x");
  });

  it("returns null for junk", () => {
    expect(summarizeCspReport("not json")).toBeNull();
    expect(summarizeCspReport("{}")).toBeNull();
  });
});