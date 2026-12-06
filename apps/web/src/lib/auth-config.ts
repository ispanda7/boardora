/** Rules for BRD-E1-S3: which sign-in methods a workspace offers. Pure, so they are unit-tested. */

export const METHODS = ["google", "github", "microsoft", "ldap", "saml"] as const;
export type AuthMethod = (typeof METHODS)[number];
export const OPTIONAL_METHODS: readonly AuthMethod[] = ["ldap", "saml"];

export type MethodConfig = {
  enabled: boolean;
  client_id: string;
  /** The secret is write-only: the server returns only whether one is stored, never the value. */
  has_secret: boolean;
  /** Set after a passing test for the config as saved. Editing the config clears it. */
  tested: boolean;
};
export type AuthConfig = { methods: Record<AuthMethod, MethodConfig>; sso_required: boolean };

export const emptyMethod = (): MethodConfig => ({ enabled: false, client_id: "", has_secret: false, tested: false });
export const emptyConfig = (): AuthConfig => ({
  methods: Object.fromEntries(METHODS.map((m) => [m, emptyMethod()])) as Record<AuthMethod, MethodConfig>,
  sso_required: false,
});

export type EnableBlock = "NOT_CONFIGURED" | "NOT_TESTED";

/** A method can be switched on only when it is configured and its saved config passed a test. Turning off is always allowed. */
export function enableBlock(m: MethodConfig): EnableBlock | null {
  if (!m.client_id.trim() || !m.has_secret) return "NOT_CONFIGURED";
  if (!m.tested) return "NOT_TESTED";
  return null;
}

export type LoginOption = AuthMethod | "email";

/** Options on the login page. Email + password is the fallback when no SSO method is on, and is hidden when SSO is required. */
export function loginOptions(c: AuthConfig): LoginOption[] {
  const on = METHODS.filter((m) => c.methods[m].enabled);
  if (c.sso_required && on.length) return on;
  return [...on, "email"];
}

/** SSO-only needs at least one working SSO method, or nobody could sign in. */
export const canRequireSso = (c: AuthConfig) => METHODS.some((m) => c.methods[m].enabled);
