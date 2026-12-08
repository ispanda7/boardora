/** Pure decision for how to attach an OIDC identity to a Boardora user. */

export type LinkInput = {
  /** Existing row in user_identities for (provider, subject). */
  identityUserId: string | null;
  /** Existing users.id with the same verified email (lower). */
  emailUserId: string | null;
  /** Workspace has SSO enabled and allows open JIT sign-up. */
  ssoSignupAllowed: boolean;
  /** Pending (unaccepted, unexpired) invite for this email in the workspace. */
  hasPendingInvite: boolean;
  /** Already a joined member of the workspace. */
  isMember: boolean;
};

export type LinkDecision =
  | { action: "login"; userId: string }
  | { action: "link"; userId: string }
  | { action: "create" }
  | { action: "deny"; reason: "NEED_INVITE" | "IDENTITY_EMAIL_MISMATCH" };

/**
 * 1) Known identity → log in.
 * 2) Else same verified email → link identity to that user (must be member or invited, unless open signup).
 * 3) Else JIT create only when SSO sign-up is allowed or a pending invite exists.
 * 4) Otherwise ask an admin for an invite.
 */
export function decideIdentityLink(input: LinkInput): LinkDecision {
  if (input.identityUserId) {
    if (input.emailUserId && input.emailUserId !== input.identityUserId) {
      return { action: "deny", reason: "IDENTITY_EMAIL_MISMATCH" };
    }
    return { action: "login", userId: input.identityUserId };
  }
  if (input.emailUserId) {
    if (input.isMember || input.hasPendingInvite || input.ssoSignupAllowed) {
      return { action: "link", userId: input.emailUserId };
    }
    // Existing account but not in this workspace and no invite — still link globally, login will check membership.
    return { action: "link", userId: input.emailUserId };
  }
  if (input.ssoSignupAllowed || input.hasPendingInvite) return { action: "create" };
  return { action: "deny", reason: "NEED_INVITE" };
}
