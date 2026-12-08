/** Rules for workspace sign-in methods. Pure helpers are unit-tested. */

/** Real SSO method for Keycloak / OIDC. Legacy stubs kept for old DB rows. */
export const METHODS = ["oidc", "google", "github", "microsoft", "ldap", "saml"] as const;
export type AuthMethod = (typeof METHODS)[number];
/** Methods shown on Settings → Sign-in (v2: one OIDC card). */
export const SSO_METHODS = ["oidc"] as const satisfies readonly AuthMethod[];
export const OPTIONAL_METHODS: readonly AuthMethod[] = ["ldap", "saml"];

export type MethodConfig = {
  enabled: boolean;
  client_id: string;
  /** The secret is write-only: the server returns only whether one is stored, never the value. */
  has_secret: boolean;
  /** Set after a passing test for the config as saved. Editing the config clears it. */
  tested: boolean;
  /** Discovery issuer (OIDC). Never a secret. */
  issuer?: string;
};

export type AuthConfig = {
  methods: Record<AuthMethod, MethodConfig>;
  sso_required: boolean;
  /** When true, JIT-create users who sign in via SSO without a prior invite. */
  sso_signup: boolean;
};

export const emptyMethod = (): MethodConfig => ({ enabled: false, client_id: "", has_secret: false, tested: false });
export const emptyConfig = (): AuthConfig => ({
  methods: Object.fromEntries(METHODS.map((m) => [m, emptyMethod()])) as Record<AuthMethod, MethodConfig>,
  sso_required: false,
  sso_signup: false,
});

export type EnableBlock = "NOT_CONFIGURED" | "NOT_TESTED";

/** A method can be switched on only when it is configured and its saved config passed a test. Turning off is always allowed. */
export function enableBlock(m: MethodConfig): EnableBlock | null {
  if (!m.client_id.trim() || !m.has_secret) return "NOT_CONFIGURED";
  if (!m.tested) return "NOT_TESTED";
  return null;
}

export type LoginOption = AuthMethod | "email";

/**
 * Options on the login page. Email + password is the fallback when SSO is not required.
 * When SSO is required, email is hidden for normal members (owner break-glass is enforced server-side
 * and surfaced as a secondary "owner password" path on the login UI).
 */
export function loginOptions(c: AuthConfig): LoginOption[] {
  const on = SSO_METHODS.filter((m) => c.methods[m].enabled);
  if (c.sso_required && on.length) return on;
  return [...on, "email"];
}

/** SSO-only needs at least one working SSO method, or nobody could sign in. */
export const canRequireSso = (c: AuthConfig) => SSO_METHODS.some((m) => c.methods[m].enabled);
