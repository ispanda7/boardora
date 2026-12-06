import { describe, expect, it } from "vitest";
import { checklistProgress, deriveAttention, derivePipeline } from "./home-derive";

describe("derivePipeline", () => {
  it("marks result as now when package sent without finish", () => {
    const p = derivePipeline({
      hasBoard: true,
      hasDoc: true,
      latestPackage: { id: "p1", content_hash: "abcdef1234567890", created_at: "2026-12-06T07:00:00Z", item_count: 3 },
      latestRun: { status: "running", finished_at: null },
    });
    expect(p.steps.find((s) => s.id === "result")?.state).toBe("now");
    expect(p.package?.hashShort).toContain("…");
  });
  it("empty when no content", () => {
    const p = derivePipeline({ hasBoard: false, hasDoc: false, latestPackage: null, latestRun: null });
    expect(p.steps[0]).toEqual({ id: "idea", state: "now" });
  });
});

describe("deriveAttention", () => {
  it("includes package for senders and skips own comments", () => {
    const items = deriveAttention({
      role: "sender",
      packagesAwaiting: [{ id: "p1", label: "Launch", created_at: "2026-12-06T07:00:00Z" }],
      unresolvedComments: [
        { id: "c1", doc_id: "d1", doc_title: "PRD", body: "hi", created_at: "2026-12-06T06:00:00Z", author_id: "me" },
        { id: "c2", doc_id: "d1", doc_title: "PRD", body: "other", created_at: "2026-12-06T06:30:00Z", author_id: "them" },
      ],
      pendingInvites: [{ email: "a@example.com", expires_at: "2026-12-10T00:00:00Z" }],
      userId: "me",
      workspaceId: "ws",
    });
    expect(items.some((i) => i.kind === "package_confirm")).toBe(true);
    expect(items.some((i) => i.kind === "doc_comment" && i.id === "cmt:c2")).toBe(true);
    expect(items.some((i) => i.kind === "pending_invite")).toBe(false);
  });
});

describe("checklistProgress", () => {
  it("counts done", () => {
    expect(checklistProgress({ boardCreated: true, requirementLinked: false, packageReviewed: true, sent: false }).done).toBe(2);
  });
});
