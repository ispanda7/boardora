/** Keycloak / OIDC env helpers with no heavy dependencies (safe for unit-test import graphs). */

export function oidcEnv(): { issuer: string; clientId: string; clientSecret: string; appBase: string } | null {
  const issuer = (process.env.KEYCLOAK_ISSUER || "").trim().replace(/\/$/, "");
  const clientId = (process.env.KEYCLOAK_CLIENT_ID || "").trim();
  const clientSecret = (process.env.KEYCLOAK_CLIENT_SECRET || "").trim();
  const appBase = (process.env.APP_BASE_URL || "http://localhost:3100").trim().replace(/\/$/, "");
  if (!issuer || !clientId || !clientSecret) return null;
  return { issuer, clientId, clientSecret, appBase };
}

export function redirectUri(appBase: string): string {
  return `${appBase}/api/v1/auth/oidc/callback`;
}

/** Fetch discovery + JWKS — used by Settings → Test connection. */
export async function testOidcConnection(): Promise<{ ok: boolean; code?: "UNREACHABLE" | "BAD_CLIENT" | "NO_JWKS" }> {
  const env = oidcEnv();
  if (!env) return { ok: false, code: "BAD_CLIENT" };
  try {
    const discoRes = await fetch(`${env.issuer}/.well-known/openid-configuration`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!discoRes.ok) return { ok: false, code: "UNREACHABLE" };
    const meta = (await discoRes.json()) as { issuer?: string; jwks_uri?: string; authorization_endpoint?: string };
    if (!meta.issuer || meta.issuer.replace(/\/$/, "") !== env.issuer) return { ok: false, code: "BAD_CLIENT" };
    if (!meta.jwks_uri || !meta.authorization_endpoint) return { ok: false, code: "BAD_CLIENT" };
    const jwksRes = await fetch(meta.jwks_uri, { signal: AbortSignal.timeout(8000) });
    if (!jwksRes.ok) return { ok: false, code: "NO_JWKS" };
    const jwks = (await jwksRes.json()) as { keys?: unknown[] };
    if (!Array.isArray(jwks.keys) || !jwks.keys.length) return { ok: false, code: "NO_JWKS" };
    return { ok: true };
  } catch {
    return { ok: false, code: "UNREACHABLE" };
  }
}
