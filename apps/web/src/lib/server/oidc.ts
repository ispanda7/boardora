import * as client from "openid-client";
import { query } from "@/lib/db";
import { uuid } from "@/lib/ids";
import { validateIdTokenClaims, type IdTokenClaims } from "@/lib/oidc/claims";
import { decideIdentityLink } from "@/lib/oidc/link";
import {
  openOidcCookie,
  pkceChallengeS256,
  randomNonce,
  randomPkceVerifier,
  randomState,
  safeEqual,
  sealOidcCookie,
  type OidcFlowCookie,
} from "@/lib/oidc/pkce";
import { sessionSecret } from "@/lib/server/app-secrets";
import { oidcEnv, redirectUri } from "@/lib/server/oidc-env";
import { insertSession } from "@/lib/session";

export { oidcEnv, redirectUri, testOidcConnection } from "@/lib/server/oidc-env";

export const OIDC_FLOW_COOKIE = "boardora_oidc";
export const OIDC_PROVIDER = "keycloak";
const FLOW_TTL_MS = 10 * 60_000;

async function discoveredConfig() {
  const env = oidcEnv();
  if (!env) throw new Error("OIDC_NOT_CONFIGURED");
  const execute = env.issuer.startsWith("http://") ? [client.allowInsecureRequests] : [];
  return client.discovery(
    new URL(env.issuer),
    env.clientId,
    { client_secret: env.clientSecret },
    client.ClientSecretPost(env.clientSecret),
    { execute },
  );
}

function sanitizeNext(next: string | null | undefined, workspaceId: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return `/workspaces/${workspaceId}`;
  return next;
}

export async function buildOidcStart(opts: {
  workspaceId: string;
  next?: string | null;
}): Promise<{ url: string; cookieValue: string; maxAge: number }> {
  const env = oidcEnv();
  if (!env) throw new Error("OIDC_NOT_CONFIGURED");
  const { rows } = await query<{ enabled: boolean }>(
    `SELECT enabled FROM auth_methods WHERE workspace_id = $1 AND method = 'oidc'`,
    [opts.workspaceId],
  );
  if (!rows[0]?.enabled) throw new Error("SSO_DISABLED");

  const state = randomState();
  const nonce = randomNonce();
  const verifier = randomPkceVerifier();
  const challenge = pkceChallengeS256(verifier);
  const flow: OidcFlowCookie = {
    state,
    nonce,
    verifier,
    workspaceId: opts.workspaceId,
    next: sanitizeNext(opts.next, opts.workspaceId),
    exp: Date.now() + FLOW_TTL_MS,
  };
  const secret = await sessionSecret();
  const cookieValue = sealOidcCookie(flow, secret);

  const config = await discoveredConfig();
  const url = client.buildAuthorizationUrl(config, {
    redirect_uri: redirectUri(env.appBase),
    scope: "openid email profile",
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
    nonce,
  });

  return { url: url.href, cookieValue, maxAge: Math.floor(FLOW_TTL_MS / 1000) };
}

export type OidcCallbackResult =
  | { ok: true; next: string; sessionId: string; sessionExpires: Date }
  | { ok: false; code: string; workspaceId?: string };

export async function handleOidcCallback(
  reqUrl: URL,
  cookieToken: string | undefined,
  meta: { userAgent?: string; ip?: string },
): Promise<OidcCallbackResult> {
  const env = oidcEnv();
  if (!env) return { ok: false, code: "OIDC_NOT_CONFIGURED" };
  const secret = await sessionSecret();
  const flow = cookieToken ? openOidcCookie(cookieToken, secret) : null;
  if (!flow) return { ok: false, code: "FLOW_EXPIRED" };

  const returnedState = reqUrl.searchParams.get("state") || "";
  if (!safeEqual(returnedState, flow.state)) return { ok: false, code: "BAD_STATE", workspaceId: flow.workspaceId };
  if (reqUrl.searchParams.get("error")) {
    return { ok: false, code: "IDP_ERROR", workspaceId: flow.workspaceId };
  }

  let tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers;
  try {
    const config = await discoveredConfig();
    // Keycloak may redirect to 127.0.0.1 while APP_BASE_URL is localhost — normalize host for exchange.
    const callbackUrl = new URL(reqUrl.href);
    callbackUrl.protocol = new URL(env.appBase).protocol;
    callbackUrl.host = new URL(env.appBase).host;
    tokens = await client.authorizationCodeGrant(config, callbackUrl, {
      pkceCodeVerifier: flow.verifier,
      expectedState: flow.state,
      expectedNonce: flow.nonce,
      idTokenExpected: true,
    });
  } catch {
    return { ok: false, code: "TOKEN_EXCHANGE", workspaceId: flow.workspaceId };
  }

  const claims = (tokens.claims?.() ?? {}) as IdTokenClaims;
  const checked = validateIdTokenClaims(claims, {
    issuer: env.issuer,
    clientId: env.clientId,
    nonce: flow.nonce,
  });
  if (!checked.ok) return { ok: false, code: checked.reason, workspaceId: flow.workspaceId };

  const email = claims.email!.trim().toLowerCase();
  const subject = claims.sub!;
  const idToken = typeof tokens.id_token === "string" ? tokens.id_token : null;

  const linked = await linkOrCreateUser({
    workspaceId: flow.workspaceId,
    email,
    subject,
  });
  if (!linked.ok) return { ok: false, code: linked.code, workspaceId: flow.workspaceId };

  // Accept a pending invite into a membership before checking access.
  const { rows: pending } = await query<{ role: string }>(
    `SELECT role FROM invites
     WHERE workspace_id = $1 AND lower(email) = lower($2) AND accepted_at IS NULL AND expires_at > now()
     LIMIT 1`,
    [flow.workspaceId, email],
  );
  if (pending[0]) {
    await query(
      `INSERT INTO memberships (workspace_id, user_id, role, joined_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (workspace_id, user_id) DO UPDATE
         SET role = EXCLUDED.role, joined_at = COALESCE(memberships.joined_at, now())`,
      [flow.workspaceId, linked.userId, pending[0].role],
    );
    await query(
      `UPDATE invites SET accepted_at = now()
       WHERE workspace_id = $1 AND lower(email) = lower($2) AND accepted_at IS NULL`,
      [flow.workspaceId, email],
    );
  }

  const { rows: mem } = await query(
    `SELECT 1 FROM memberships WHERE workspace_id = $1 AND user_id = $2 AND joined_at IS NOT NULL`,
    [flow.workspaceId, linked.userId],
  );
  if (!mem.length) {
    const { rows: wa } = await query<{ sso_signup: boolean }>(
      `SELECT sso_signup FROM workspace_auth WHERE workspace_id = $1`,
      [flow.workspaceId],
    );
    if (wa[0]?.sso_signup) {
      await query(
        `INSERT INTO memberships (workspace_id, user_id, role, joined_at)
         VALUES ($1, $2, 'viewer', now())
         ON CONFLICT (workspace_id, user_id) DO UPDATE SET joined_at = COALESCE(memberships.joined_at, now())`,
        [flow.workspaceId, linked.userId],
      );
    } else {
      return { ok: false, code: "NEED_INVITE", workspaceId: flow.workspaceId };
    }
  }

  const session = await insertSession(linked.userId, true, {
    authVia: "oidc",
    userAgent: meta.userAgent,
    ip: meta.ip,
    idToken,
  });

  return { ok: true, next: flow.next, sessionId: session.id, sessionExpires: session.expires };
}

async function linkOrCreateUser(opts: {
  workspaceId: string;
  email: string;
  subject: string;
}): Promise<{ ok: true; userId: string } | { ok: false; code: string }> {
  const { rows: idRows } = await query<{ user_id: string }>(
    `SELECT user_id FROM user_identities WHERE provider = $1 AND subject = $2`,
    [OIDC_PROVIDER, opts.subject],
  );
  const { rows: emailRows } = await query<{ id: string }>(`SELECT id FROM users WHERE lower(email) = lower($1)`, [
    opts.email,
  ]);
  const { rows: memRows } = await query(
    `SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.workspace_id = $1 AND lower(u.email) = lower($2) AND m.joined_at IS NOT NULL`,
    [opts.workspaceId, opts.email],
  );
  const { rows: invRows } = await query(
    `SELECT 1 FROM invites WHERE workspace_id = $1 AND lower(email) = lower($2)
      AND accepted_at IS NULL AND expires_at > now()`,
    [opts.workspaceId, opts.email],
  );
  const { rows: wa } = await query<{ sso_signup: boolean; enabled: boolean | null }>(
    `SELECT wa.sso_signup, am.enabled
     FROM workspace_auth wa
     LEFT JOIN auth_methods am ON am.workspace_id = wa.workspace_id AND am.method = 'oidc'
     WHERE wa.workspace_id = $1`,
    [opts.workspaceId],
  );
  // Also allow signup flag when workspace_auth row missing
  const ssoSignup = wa[0]?.sso_signup === true;

  const decision = decideIdentityLink({
    identityUserId: idRows[0]?.user_id ?? null,
    emailUserId: emailRows[0]?.id ?? null,
    ssoSignupAllowed: ssoSignup,
    hasPendingInvite: invRows.length > 0,
    isMember: memRows.length > 0,
  });

  if (decision.action === "deny") return { ok: false, code: decision.reason };
  if (decision.action === "login" || decision.action === "link") {
    if (decision.action === "link") {
      await query(
        `INSERT INTO user_identities (user_id, provider, subject, email)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (provider, subject) DO UPDATE SET email = EXCLUDED.email`,
        [decision.userId, OIDC_PROVIDER, opts.subject, opts.email],
      );
    }
    return { ok: true, userId: decision.userId };
  }

  // create
  const userId = uuid();
  await query(`INSERT INTO users (id, email, password_hash) VALUES ($1, $2, NULL)`, [userId, opts.email]);
  await query(`INSERT INTO user_identities (user_id, provider, subject, email) VALUES ($1, $2, $3, $4)`, [
    userId,
    OIDC_PROVIDER,
    opts.subject,
    opts.email,
  ]);
  return { ok: true, userId };
}

export async function buildEndSessionUrl(idToken: string | null | undefined): Promise<string | null> {
  const env = oidcEnv();
  if (!env) return null;
  try {
    const config = await discoveredConfig();
    const end = config.serverMetadata().end_session_endpoint;
    if (!end) return null;
    const url = new URL(end);
    url.searchParams.set("post_logout_redirect_uri", `${env.appBase}/`);
    url.searchParams.set("client_id", env.clientId);
    if (idToken) url.searchParams.set("id_token_hint", idToken);
    return url.href;
  } catch {
    return null;
  }
}
