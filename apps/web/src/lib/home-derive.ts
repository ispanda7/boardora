import { CAPS, can, type Capability } from "./permissions";
import type { MemberRole } from "./workspace";

export type PipelineStep = "idea" | "doc" | "package" | "sent" | "result";

export type PipelineState = {
  steps: Array<{ id: PipelineStep; state: "done" | "now" | "todo" }>;
  package?: {
    id: string;
    hash: string;
    hashShort: string;
    itemCount: number;
    sentAt: string | null;
    resultStatus: "none" | "pending" | "succeeded" | "failed";
    label: string;
  } | null;
};

export function derivePipeline(input: {
  hasBoard: boolean;
  hasDoc: boolean;
  latestPackage: null | {
    id: string;
    content_hash: string;
    created_at: string;
    item_count: number;
    label?: string;
  };
  latestRun: null | { status: string; finished_at: string | null };
}): PipelineState {
  const pkg = input.latestPackage;
  const run = input.latestRun;
  const hasPkg = !!pkg;
  const hasSent = !!run;
  const hasResult = !!run && (run.status === "succeeded" || run.status === "failed");
  const order: PipelineStep[] = ["idea", "doc", "package", "sent", "result"];
  const flags = {
    idea: input.hasBoard,
    doc: input.hasDoc,
    package: hasPkg,
    sent: hasSent,
    result: hasResult,
  };
  let nowSet = false;
  const steps = order.map((id) => {
    if (flags[id]) return { id, state: "done" as const };
    if (!nowSet) {
      nowSet = true;
      return { id, state: "now" as const };
    }
    return { id, state: "todo" as const };
  });
  if (!pkg) return { steps, package: null };
  const hash = pkg.content_hash;
  let resultStatus: "none" | "pending" | "succeeded" | "failed" = "none";
  if (run?.status === "succeeded") resultStatus = "succeeded";
  else if (run?.status === "failed") resultStatus = "failed";
  else if (run) resultStatus = "pending";
  return {
    steps,
    package: {
      id: pkg.id,
      hash,
      hashShort: hash.length > 12 ? `${hash.slice(0, 6)}…${hash.slice(-4)}` : hash,
      itemCount: pkg.item_count,
      sentAt: run ? pkg.created_at : null,
      resultStatus,
      label: pkg.label || "Context package",
    },
  };
}

export type AttentionKind = "package_confirm" | "doc_comment" | "pending_invite";

export type AttentionItem = {
  id: string;
  kind: AttentionKind;
  title: string;
  body: string;
  href: string;
  at: string;
};

export function deriveAttention(input: {
  role: MemberRole;
  packagesAwaiting: Array<{ id: string; label: string; created_at: string }>;
  unresolvedComments: Array<{ id: string; doc_id: string; doc_title: string; body: string; created_at: string; author_id: string }>;
  pendingInvites: Array<{ email: string; expires_at: string }>;
  userId: string;
  workspaceId: string;
}): AttentionItem[] {
  const out: AttentionItem[] = [];
  if (can(input.role, "send")) {
    for (const p of input.packagesAwaiting) {
      out.push({
        id: `pkg:${p.id}`,
        kind: "package_confirm",
        title: p.label || "Package awaiting confirm",
        body: "Review & send is ready for your confirmation.",
        href: `/workspaces/${input.workspaceId}/packages/${p.id}`,
        at: p.created_at,
      });
    }
  }
  for (const c of input.unresolvedComments) {
    if (c.author_id === input.userId) continue;
    out.push({
      id: `cmt:${c.id}`,
      kind: "doc_comment",
      title: c.doc_title,
      body: c.body.slice(0, 120),
      href: `/workspaces/${input.workspaceId}/docs/${c.doc_id}`,
      at: c.created_at,
    });
  }
  if (can(input.role, "manage_members")) {
    for (const inv of input.pendingInvites) {
      out.push({
        id: `inv:${inv.email}`,
        kind: "pending_invite",
        title: inv.email,
        body: "Invite still pending.",
        href: `/workspaces/${input.workspaceId}/settings/members`,
        at: inv.expires_at,
      });
    }
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : -1));
}

export function checklistProgress(flags: {
  boardCreated: boolean;
  requirementLinked: boolean;
  packageReviewed: boolean;
  sent: boolean;
}): { done: number; total: number; items: Array<{ id: string; done: boolean }> } {
  const items = [
    { id: "board", done: flags.boardCreated },
    { id: "link", done: flags.requirementLinked },
    { id: "review", done: flags.packageReviewed },
    { id: "sent", done: flags.sent },
  ];
  return { done: items.filter((i) => i.done).length, total: items.length, items };
}

/** Caps shown in the role matrix / dropdown descriptions. */
export function roleCapsList(role: MemberRole): Capability[] {
  return [...CAPS[role]];
}
