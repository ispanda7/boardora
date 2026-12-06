import type { MemberRole } from "./workspace";

/** What each role may do in a workspace (BRD-E1-S2). The server re-checks; this only drives what the UI shows. */
export type Capability = "view" | "edit" | "send" | "manage_members";

export const CAPS: Record<MemberRole, readonly Capability[]> = {
  owner: ["view", "edit", "send", "manage_members"],
  editor: ["view", "edit"],
  sender: ["view", "send"],
  viewer: ["view"],
  agent: ["view", "edit"],
};

export const can = (role: MemberRole, cap: Capability) => CAPS[role].includes(cap);

/** Capabilities a member would lose by moving from one role to another. Empty = not a degradation. */
export const lostCapabilities = (from: MemberRole, to: MemberRole): Capability[] =>
  CAPS[from].filter((c) => !CAPS[to].includes(c));

export type RoleChangeBlock = "SELF_OWNER" | "LAST_OWNER" | "NOT_ALLOWED";

/** Only owners change roles. The owner role is never changed here, so a workspace always keeps its owner. */
export function roleChangeBlock(actor: MemberRole, target: MemberRole, targetIsSelf: boolean): RoleChangeBlock | null {
  if (!can(actor, "manage_members")) return "NOT_ALLOWED";
  if (target === "owner") return targetIsSelf ? "SELF_OWNER" : "LAST_OWNER";
  return null;
}
