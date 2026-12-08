import type { MemberRole } from "./workspace";

/**
 * Workspace capability matrix (single source of truth).
 * Owner: everything including transfer ownership + danger zone / SSO secrets.
 * Admin: everything except transfer ownership, delete workspace, and SSO secret changes
 *   (admin may view sign-in methods).
 * Editor: edit boards/docs, create packages, comment.
 * Commenter: view + comment only.
 * Viewer: read only.
 * Sender: view + review & send packages.
 * Agent: view + edit (automation; same as before).
 */
export type Capability =
  | "view"
  | "edit"
  | "comment"
  | "send"
  | "manage_members"
  | "manage_settings"
  | "transfer_ownership";

export const ALL_CAPABILITIES: readonly Capability[] = [
  "view",
  "edit",
  "comment",
  "send",
  "manage_members",
  "manage_settings",
  "transfer_ownership",
] as const;

export const CAPS: Record<MemberRole, readonly Capability[]> = {
  owner: ["view", "edit", "comment", "send", "manage_members", "manage_settings", "transfer_ownership"],
  admin: ["view", "edit", "comment", "send", "manage_members"],
  editor: ["view", "edit", "comment"],
  commenter: ["view", "comment"],
  viewer: ["view"],
  sender: ["view", "send"],
  agent: ["view", "edit", "comment"],
};

export const can = (role: MemberRole, cap: Capability) => CAPS[role].includes(cap);

/** Capabilities a member would lose by moving from one role to another. Empty = not a degradation. */
export const lostCapabilities = (from: MemberRole, to: MemberRole): Capability[] =>
  CAPS[from].filter((c) => !CAPS[to].includes(c));

export type RoleChangeBlock = "SELF_OWNER" | "LAST_OWNER" | "NOT_ALLOWED" | "OWNER_TARGET";

/**
 * Who may change roles: owner and admin (manage_members).
 * Owner role is never assigned via this path (use transferOwnership).
 * Admins cannot change an owner's role.
 */
export function roleChangeBlock(
  actor: MemberRole,
  target: MemberRole,
  targetIsSelf: boolean,
): RoleChangeBlock | null {
  if (!can(actor, "manage_members")) return "NOT_ALLOWED";
  if (target === "owner") return targetIsSelf ? "SELF_OWNER" : "OWNER_TARGET";
  return null;
}
