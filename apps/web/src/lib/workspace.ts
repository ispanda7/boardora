/** Pure rules for BRD-E1-S1 (workspace + invites). No I/O, so they are unit-tested. */

/** Roles assignable via invite / role menu (not owner — use transfer). */
export const INVITE_ROLES = ["admin", "editor", "commenter", "viewer", "sender", "agent"] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];
export type MemberRole = InviteRole | "owner";

/** Roles allowed on reusable workspace invite links. */
export const LINK_INVITE_ROLES = ["viewer", "commenter", "editor"] as const;
export type LinkInviteRole = (typeof LINK_INVITE_ROLES)[number];

/** Display / matrix column order. */
export const ROLE_ORDER: MemberRole[] = [
  "owner",
  "admin",
  "editor",
  "commenter",
  "viewer",
  "sender",
  "agent",
];

export const NAME_MIN = 3;
export const NAME_MAX = 50;
export const INVITE_TTL_DAYS = 7;
export const MAX_INVITES_PER_BATCH = 50;

export type NameProblem = "NAME_LENGTH" | "NAME_TAKEN";

/** Name is 3–50 characters after trimming and unique among the user's workspaces (case-insensitive). */
export function checkWorkspaceName(name: string, existing: string[]): NameProblem | null {
  const n = name.trim();
  if (n.length < NAME_MIN || n.length > NAME_MAX) return "NAME_LENGTH";
  if (existing.some((e) => e.trim().toLowerCase() === n.toLowerCase())) return "NAME_TAKEN";
  return null;
}

const EMAIL = /^[^\s@,;<>()[\]]+@[^\s@,;<>()[\]]+\.[^\s@,;<>()[\]]{2,}$/;

export type ParsedEmails = { valid: string[]; invalid: string[]; duplicates: string[]; tooMany: boolean };

/** Accepts commas, semicolons, spaces and new lines. Lower-cases, de-duplicates, keeps the order typed. */
export function parseEmails(raw: string): ParsedEmails {
  const parts = raw.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  const duplicates: string[] = [];
  for (const p of parts) {
    const e = p.toLowerCase();
    if (!EMAIL.test(e)) {
      invalid.push(p);
    } else if (seen.has(e)) {
      duplicates.push(e);
    } else {
      seen.add(e);
      valid.push(e);
    }
  }
  return { valid, invalid, duplicates, tooMany: valid.length > MAX_INVITES_PER_BATCH };
}

export type InviteStatus = "pending" | "joined" | "expired";

export function inviteStatus(m: { joined_at: string | null; invite_expires_at: string | null }, now = Date.now()): InviteStatus {
  if (m.joined_at) return "joined";
  if (m.invite_expires_at && Date.parse(m.invite_expires_at) <= now) return "expired";
  return "pending";
}

export const inviteExpiry = (from = Date.now()) => new Date(from + INVITE_TTL_DAYS * 86_400_000).toISOString();
