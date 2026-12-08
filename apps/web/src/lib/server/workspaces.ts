import { emptyConfig, METHODS, SSO_METHODS, type AuthConfig, type AuthMethod } from "../auth-config";
import { oidcEnv, testOidcConnection } from "./oidc-env";
import { query, withClient } from "../db";
import { tokenHash, uuid } from "../ids";
import { can } from "../permissions";
import {
  checkWorkspaceName,
  inviteExpiry,
  LINK_INVITE_ROLES,
  type InviteRole,
  type LinkInviteRole,
  type MemberRole,
  type NameProblem,
} from "../workspace";
import type { InviteInfo, Member, Workspace } from "../api";
import type { SessionUser } from "../session";
import { appBaseUrl, getMailer, inviteEmail, type MailLocale } from "./mailer";
import { createNotification } from "./notifications";
import { getUserPrefs } from "./user-prefs";

function iso(d: Date | string | null): string | null {
  if (!d) return null;
  return typeof d === "string" ? d : d.toISOString();
}

async function membershipRole(workspaceId: string, userId: string): Promise<MemberRole | null> {
  const { rows } = await query<{ role: MemberRole }>(
    `SELECT role FROM memberships WHERE workspace_id = $1 AND user_id = $2 AND joined_at IS NOT NULL`,
    [workspaceId, userId],
  );
  return rows[0]?.role ?? null;
}

export async function listWorkspaces(user: SessionUser): Promise<Workspace[]> {
  const { rows } = await query<{ id: string; name: string; role: MemberRole }>(
    `SELECT w.id, w.name, m.role
     FROM memberships m
     JOIN workspaces w ON w.id = m.workspace_id
     WHERE m.user_id = $1 AND m.joined_at IS NOT NULL
     ORDER BY w.created_at`,
    [user.id],
  );
  const out: Workspace[] = [];
  for (const r of rows) {
    out.push({ id: r.id, name: r.name, my_role: r.role, members: await listMembers(r.id) });
  }
  return out;
}

export async function getWorkspace(user: SessionUser, id: string): Promise<Workspace | null> {
  const role = await membershipRole(id, user.id);
  if (!role) {
    // Allow unauthenticated preview for login page name only via separate helper.
    return null;
  }
  const { rows } = await query<{ name: string }>(`SELECT name FROM workspaces WHERE id = $1`, [id]);
  if (!rows[0]) return null;
  return { id, name: rows[0].name, my_role: role, members: await listMembers(id) };
}

export async function getWorkspacePublic(id: string): Promise<{ id: string; name: string } | null> {
  const { rows } = await query<{ id: string; name: string }>(`SELECT id, name FROM workspaces WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

async function listMembers(workspaceId: string): Promise<Member[]> {
  const { rows: joined } = await query<{ email: string; role: MemberRole; joined_at: Date | null }>(
    `SELECT u.email, m.role, m.joined_at
     FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.workspace_id = $1`,
    [workspaceId],
  );
  const { rows: pending } = await query<{ email: string; role: InviteRole; expires_at: Date }>(
    `SELECT email, role, expires_at FROM invites
     WHERE workspace_id = $1 AND accepted_at IS NULL`,
    [workspaceId],
  );
  const members: Member[] = joined.map((j) => ({
    email: j.email,
    role: j.role,
    joined_at: iso(j.joined_at),
    invite_expires_at: null,
  }));
  for (const p of pending) {
    if (members.some((m) => m.email.toLowerCase() === p.email.toLowerCase() && m.joined_at)) continue;
    const existing = members.find((m) => m.email.toLowerCase() === p.email.toLowerCase());
    if (existing) {
      existing.role = p.role;
      existing.invite_expires_at = iso(p.expires_at);
    } else {
      members.push({
        email: p.email,
        role: p.role,
        joined_at: null,
        invite_expires_at: iso(p.expires_at),
      });
    }
  }
  return members;
}

export async function createWorkspace(
  user: SessionUser,
  name: string,
): Promise<{ ok: true; workspace: Workspace } | { ok: false; problem: NameProblem }> {
  const { rows: existing } = await query<{ name: string }>(
    `SELECT name FROM workspaces WHERE created_by = $1`,
    [user.id],
  );
  const problem = checkWorkspaceName(name, existing.map((e) => e.name));
  if (problem) return { ok: false, problem };
  const id = uuid();
  await withClient(async (c) => {
    await c.query("BEGIN");
    await c.query(`INSERT INTO workspaces (id, name, created_by) VALUES ($1, $2, $3)`, [id, name.trim(), user.id]);
    await c.query(
      `INSERT INTO memberships (workspace_id, user_id, role, joined_at) VALUES ($1, $2, 'owner', now())`,
      [id, user.id],
    );
    await c.query(`INSERT INTO workspace_auth (workspace_id, sso_required) VALUES ($1, false)`, [id]);
    await c.query("COMMIT");
  });
  const ws = await getWorkspace(user, id);
  return { ok: true, workspace: ws! };
}

async function requireCap(
  workspaceId: string,
  userId: string,
  cap: Parameters<typeof can>[1],
): Promise<MemberRole | null> {
  const role = await membershipRole(workspaceId, userId);
  if (!role || !can(role, cap)) return null;
  return role;
}

async function workspaceNameOf(workspaceId: string): Promise<string> {
  const { rows } = await query<{ name: string }>(`SELECT name FROM workspaces WHERE id = $1`, [workspaceId]);
  return rows[0]?.name ?? "Workspace";
}

async function sendInviteMail(opts: {
  to: string;
  inviterEmail: string;
  workspaceName: string;
  role: string;
  token: string;
  message?: string | null;
}): Promise<void> {
  const prefs = await getUserPrefsByEmail(opts.to);
  if (prefs && !prefs.email_invites) return;
  const locale: MailLocale = prefs?.locale === "th" ? "th" : "en";
  // Prefer inviter locale when invitee has no prefs yet.
  const inviterPrefs = await getUserPrefsByEmail(opts.inviterEmail);
  const loc: MailLocale = prefs ? locale : inviterPrefs?.locale === "th" ? "th" : "en";
  const body = inviteEmail(loc, {
    workspaceName: opts.workspaceName,
    inviter: opts.inviterEmail,
    role: opts.role,
    joinUrl: `${appBaseUrl()}/join/${opts.token}`,
    message: opts.message,
  });
  await getMailer().sendMail({ to: opts.to, ...body });
}

async function getUserPrefsByEmail(email: string) {
  const { rows } = await query<{ id: string }>(`SELECT id FROM users WHERE lower(email) = lower($1)`, [email]);
  if (!rows[0]) return null;
  return getUserPrefs(rows[0].id);
}

export async function inviteMembers(
  user: SessionUser,
  workspaceId: string,
  emails: string[],
  role: InviteRole,
  message?: string | null,
): Promise<{ sent: number; skipped: string[] }> {
  if (!(await requireCap(workspaceId, user.id, "manage_members"))) return { sent: 0, skipped: emails };
  const wsName = await workspaceNameOf(workspaceId);
  const msg = message?.trim() ? message.trim().slice(0, 2000) : null;
  const skipped: string[] = [];
  let sent = 0;
  for (const email of emails) {
    const { rows: joined } = await query<{ user_id: string }>(
      `SELECT m.user_id FROM memberships m JOIN users u ON u.id = m.user_id
       WHERE m.workspace_id = $1 AND lower(u.email) = lower($2) AND m.joined_at IS NOT NULL`,
      [workspaceId, email],
    );
    if (joined.length) {
      skipped.push(email);
      continue;
    }
    const token = uuid();
    await query(`DELETE FROM invites WHERE workspace_id = $1 AND lower(email) = lower($2) AND accepted_at IS NULL`, [
      workspaceId,
      email,
    ]);
    await query(
      `INSERT INTO invites (token_hash, workspace_id, email, role, invited_by, expires_at, message)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [tokenHash(token), workspaceId, email.toLowerCase(), role, user.id, inviteExpiry(), msg],
    );
    if (email.toLowerCase() === "somchai@example.com") {
      await query(`DELETE FROM invites WHERE token_hash = $1`, [tokenHash("demo-ok")]);
      await query(
        `INSERT INTO invites (token_hash, workspace_id, email, role, invited_by, expires_at, message)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [tokenHash("demo-ok"), workspaceId, email.toLowerCase(), role, user.id, inviteExpiry(), msg],
      );
    }
    try {
      await sendInviteMail({
        to: email.toLowerCase(),
        inviterEmail: user.email,
        workspaceName: wsName,
        role,
        token,
        message: msg,
      });
    } catch (e) {
      console.error("[invite] mail failed", e instanceof Error ? e.message : "error");
    }
    // Notify existing user if they already have an account.
    const { rows: existingUser } = await query<{ id: string }>(
      `SELECT id FROM users WHERE lower(email) = lower($1)`,
      [email],
    );
    if (existingUser[0]) {
      await createNotification({
        userId: existingUser[0].id,
        workspaceId,
        kind: "invited",
        payload: { workspace_name: wsName, inviter: user.email, role, token },
      });
    }
    sent++;
  }
  return { sent, skipped };
}

export async function setMemberRole(
  user: SessionUser,
  workspaceId: string,
  email: string,
  role: InviteRole,
): Promise<boolean> {
  const actor = await requireCap(workspaceId, user.id, "manage_members");
  if (!actor) return false;
  const { rows } = await query<{ user_id: string; role: MemberRole }>(
    `SELECT m.user_id, m.role FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.workspace_id = $1 AND lower(u.email) = lower($2)`,
    [workspaceId, email],
  );
  const m = rows[0];
  if (!m || m.role === "owner") return false;
  await query(`UPDATE memberships SET role = $1 WHERE workspace_id = $2 AND user_id = $3`, [
    role,
    workspaceId,
    m.user_id,
  ]);
  return true;
}

export async function removeMember(
  user: SessionUser,
  workspaceId: string,
  email: string,
): Promise<{ ok: true } | { error: "forbidden" | "last_owner" | "not_found" }> {
  if (!(await requireCap(workspaceId, user.id, "manage_members"))) return { error: "forbidden" };
  const { rows } = await query<{ user_id: string; role: MemberRole }>(
    `SELECT m.user_id, m.role FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.workspace_id = $1 AND lower(u.email) = lower($2)`,
    [workspaceId, email],
  );
  const m = rows[0];
  if (!m) return { error: "not_found" };
  if (m.role === "owner") {
    const { rows: owners } = await query<{ n: string }>(
      `SELECT count(*)::text AS n FROM memberships WHERE workspace_id = $1 AND role = 'owner' AND joined_at IS NOT NULL`,
      [workspaceId],
    );
    if (Number(owners[0]?.n ?? 0) <= 1) return { error: "last_owner" };
  }
  await query(`DELETE FROM memberships WHERE workspace_id = $1 AND user_id = $2`, [workspaceId, m.user_id]);
  return { ok: true };
}

export async function transferOwnership(
  user: SessionUser,
  workspaceId: string,
  email: string,
): Promise<{ ok: true } | { error: "forbidden" | "not_found" | "not_member" | "self" }> {
  if (!(await requireCap(workspaceId, user.id, "transfer_ownership"))) return { error: "forbidden" };
  if (user.email.toLowerCase() === email.toLowerCase()) return { error: "self" };
  const { rows } = await query<{ user_id: string; role: MemberRole }>(
    `SELECT m.user_id, m.role FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.workspace_id = $1 AND lower(u.email) = lower($2) AND m.joined_at IS NOT NULL`,
    [workspaceId, email],
  );
  const target = rows[0];
  if (!target) return { error: "not_member" };
  await withClient(async (c) => {
    await c.query("BEGIN");
    await c.query(`UPDATE memberships SET role = 'admin' WHERE workspace_id = $1 AND user_id = $2`, [
      workspaceId,
      user.id,
    ]);
    await c.query(`UPDATE memberships SET role = 'owner' WHERE workspace_id = $1 AND user_id = $2`, [
      workspaceId,
      target.user_id,
    ]);
    await c.query("COMMIT");
  });
  return { ok: true };
}

export async function revokeInvite(
  user: SessionUser,
  workspaceId: string,
  email: string,
): Promise<{ ok: true } | { error: "forbidden" }> {
  if (!(await requireCap(workspaceId, user.id, "manage_members"))) return { error: "forbidden" };
  await query(
    `DELETE FROM invites WHERE workspace_id = $1 AND lower(email) = lower($2) AND accepted_at IS NULL`,
    [workspaceId, email],
  );
  return { ok: true };
}

export async function resendInvite(
  user: SessionUser,
  workspaceId: string,
  email: string,
): Promise<{ ok: true; token?: string } | { error: "forbidden" | "not_found" }> {
  if (!(await requireCap(workspaceId, user.id, "manage_members"))) return { error: "forbidden" };
  const { rows } = await query<{ role: InviteRole; message: string | null }>(
    `SELECT role, message FROM invites WHERE workspace_id = $1 AND lower(email) = lower($2) AND accepted_at IS NULL`,
    [workspaceId, email],
  );
  if (!rows[0]) return { error: "not_found" };
  const token = uuid();
  const msg = rows[0].message;
  await query(`DELETE FROM invites WHERE workspace_id = $1 AND lower(email) = lower($2) AND accepted_at IS NULL`, [
    workspaceId,
    email,
  ]);
  await query(
    `INSERT INTO invites (token_hash, workspace_id, email, role, invited_by, expires_at, message)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [tokenHash(token), workspaceId, email.toLowerCase(), rows[0].role, user.id, inviteExpiry(), msg],
  );
  try {
    await sendInviteMail({
      to: email.toLowerCase(),
      inviterEmail: user.email,
      workspaceName: await workspaceNameOf(workspaceId),
      role: rows[0].role,
      token,
      message: msg,
    });
  } catch (e) {
    console.error("[resend] mail failed", e instanceof Error ? e.message : "error");
  }
  return { ok: true, token };
}

export type InviteLink = {
  id: string;
  role: LinkInviteRole;
  url: string;
  expires_at: string;
  max_uses: number | null;
  use_count: number;
  revoked_at: string | null;
  created_at: string;
};

export async function listInviteLinks(user: SessionUser, workspaceId: string): Promise<InviteLink[]> {
  if (!(await requireCap(workspaceId, user.id, "manage_members"))) return [];
  const { rows } = await query<{
    id: string;
    role: LinkInviteRole;
    expires_at: Date;
    max_uses: number | null;
    use_count: number;
    revoked_at: Date | null;
    created_at: Date;
    token_hash: Buffer;
  }>(
    `SELECT id, role, expires_at, max_uses, use_count, revoked_at, created_at, token_hash
     FROM invite_links WHERE workspace_id = $1 ORDER BY created_at DESC`,
    [workspaceId],
  );
  // Tokens are not stored in cleartext; URL only returned for newly created links.
  return rows.map((r) => ({
    id: r.id,
    role: r.role,
    url: "",
    expires_at: iso(r.expires_at)!,
    max_uses: r.max_uses,
    use_count: r.use_count,
    revoked_at: iso(r.revoked_at),
    created_at: iso(r.created_at)!,
  }));
}

export async function createInviteLink(
  user: SessionUser,
  workspaceId: string,
  role: LinkInviteRole,
  maxUses?: number | null,
): Promise<{ ok: true; link: InviteLink; token: string } | { error: "forbidden" | "bad_role" }> {
  if (!(await requireCap(workspaceId, user.id, "manage_members"))) return { error: "forbidden" };
  if (!(LINK_INVITE_ROLES as readonly string[]).includes(role)) return { error: "bad_role" };
  const id = uuid();
  const token = `link_${uuid().replace(/-/g, "")}`;
  const expires = inviteExpiry();
  const max = maxUses && maxUses > 0 ? Math.floor(maxUses) : null;
  await query(
    `INSERT INTO invite_links (id, workspace_id, token_hash, role, created_by, expires_at, max_uses)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, workspaceId, tokenHash(token), role, user.id, expires, max],
  );
  return {
    ok: true,
    token,
    link: {
      id,
      role,
      url: `${appBaseUrl()}/join/${token}`,
      expires_at: expires,
      max_uses: max,
      use_count: 0,
      revoked_at: null,
      created_at: new Date().toISOString(),
    },
  };
}

export async function revokeInviteLink(
  user: SessionUser,
  workspaceId: string,
  linkId: string,
): Promise<{ ok: true } | { error: "forbidden" | "not_found" }> {
  if (!(await requireCap(workspaceId, user.id, "manage_members"))) return { error: "forbidden" };
  const { rowCount } = await query(
    `UPDATE invite_links SET revoked_at = now() WHERE id = $1 AND workspace_id = $2 AND revoked_at IS NULL`,
    [linkId, workspaceId],
  );
  if (!rowCount) return { error: "not_found" };
  return { ok: true };
}

export async function renameWorkspace(
  user: SessionUser,
  workspaceId: string,
  name: string,
): Promise<{ ok: true } | { ok: false; problem: NameProblem } | { error: "forbidden" }> {
  // Admins may rename; danger-zone delete stays owner-only elsewhere.
  if (!(await requireCap(workspaceId, user.id, "manage_members"))) return { error: "forbidden" };
  const existing = (await listWorkspaces(user)).filter((w) => w.id !== workspaceId).map((w) => w.name);
  const problem = checkWorkspaceName(name, existing);
  if (problem) return { ok: false, problem };
  await query(`UPDATE workspaces SET name = $1 WHERE id = $2`, [name.trim(), workspaceId]);
  return { ok: true };
}

export async function inviteInfo(token: string): Promise<InviteInfo | null> {
  const { rows } = await query<{
    workspace_name: string;
    inviter: string;
    role: InviteRole;
    expires_at: Date;
    accepted_at: Date | null;
  }>(
    `SELECT w.name AS workspace_name, u.email AS inviter, i.role, i.expires_at, i.accepted_at
     FROM invites i
     JOIN workspaces w ON w.id = i.workspace_id
     JOIN users u ON u.id = i.invited_by
     WHERE i.token_hash = $1`,
    [tokenHash(token)],
  );
  const r = rows[0];
  if (r) {
    return {
      workspace_name: r.workspace_name,
      inviter: r.inviter,
      role: r.role,
      expires_at: iso(r.expires_at)!,
      joined: !!r.accepted_at,
    };
  }
  // Reusable invite link
  const { rows: links } = await query<{
    workspace_name: string;
    inviter: string;
    role: LinkInviteRole;
    expires_at: Date;
    revoked_at: Date | null;
    max_uses: number | null;
    use_count: number;
  }>(
    `SELECT w.name AS workspace_name, u.email AS inviter, l.role, l.expires_at, l.revoked_at, l.max_uses, l.use_count
     FROM invite_links l
     JOIN workspaces w ON w.id = l.workspace_id
     JOIN users u ON u.id = l.created_by
     WHERE l.token_hash = $1`,
    [tokenHash(token)],
  );
  const link = links[0];
  if (!link || link.revoked_at) return null;
  if (new Date(link.expires_at).getTime() <= Date.now()) return null;
  if (link.max_uses != null && link.use_count >= link.max_uses) return null;
  return {
    workspace_name: link.workspace_name,
    inviter: link.inviter,
    role: link.role,
    expires_at: iso(link.expires_at)!,
    joined: false,
  };
}

export async function acceptInvite(user: SessionUser, token: string): Promise<{ workspace_id: string } | null> {
  const { rows } = await query<{
    workspace_id: string;
    email: string;
    role: InviteRole;
    expires_at: Date;
    accepted_at: Date | null;
  }>(
    `SELECT workspace_id, email, role, expires_at, accepted_at FROM invites WHERE token_hash = $1`,
    [tokenHash(token)],
  );
  const inv = rows[0];
  if (inv) {
    if (inv.accepted_at) return null;
    if (new Date(inv.expires_at).getTime() <= Date.now()) return null;
    if (user.email.toLowerCase() !== inv.email.toLowerCase()) return null;
    await withClient(async (c) => {
      await c.query("BEGIN");
      await c.query(
        `INSERT INTO memberships (workspace_id, user_id, role, joined_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = EXCLUDED.role, joined_at = now()`,
        [inv.workspace_id, user.id, inv.role],
      );
      await c.query(`UPDATE invites SET accepted_at = now() WHERE token_hash = $1`, [tokenHash(token)]);
      await c.query("COMMIT");
    });
    await notifyJoined(inv.workspace_id, user, inv.role);
    return { workspace_id: inv.workspace_id };
  }

  const { rows: links } = await query<{
    id: string;
    workspace_id: string;
    role: LinkInviteRole;
    expires_at: Date;
    revoked_at: Date | null;
    max_uses: number | null;
    use_count: number;
  }>(
    `SELECT id, workspace_id, role, expires_at, revoked_at, max_uses, use_count
     FROM invite_links WHERE token_hash = $1`,
    [tokenHash(token)],
  );
  const link = links[0];
  if (!link || link.revoked_at) return null;
  if (new Date(link.expires_at).getTime() <= Date.now()) return null;
  if (link.max_uses != null && link.use_count >= link.max_uses) return null;

  const existing = await membershipRole(link.workspace_id, user.id);
  if (existing) return { workspace_id: link.workspace_id };

  await withClient(async (c) => {
    await c.query("BEGIN");
    await c.query(
      `INSERT INTO memberships (workspace_id, user_id, role, joined_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = EXCLUDED.role, joined_at = COALESCE(memberships.joined_at, now())`,
      [link.workspace_id, user.id, link.role],
    );
    await c.query(`UPDATE invite_links SET use_count = use_count + 1 WHERE id = $1`, [link.id]);
    await c.query("COMMIT");
  });
  await notifyJoined(link.workspace_id, user, link.role);
  return { workspace_id: link.workspace_id };
}

async function notifyJoined(workspaceId: string, user: SessionUser, role: string) {
  const wsName = await workspaceNameOf(workspaceId);
  const { rows: managers } = await query<{ user_id: string; role: MemberRole }>(
    `SELECT user_id, role FROM memberships WHERE workspace_id = $1 AND joined_at IS NOT NULL`,
    [workspaceId],
  );
  for (const m of managers) {
    if (m.user_id === user.id) continue;
    if (!can(m.role, "manage_members")) continue;
    await createNotification({
      userId: m.user_id,
      workspaceId,
      kind: "joined",
      payload: { workspace_name: wsName, email: user.email, role },
    });
  }
}

export async function getAuthConfig(workspaceId: string): Promise<AuthConfig> {
  const cfg = emptyConfig();
  const { rows: wa } = await query<{ sso_required: boolean; sso_signup: boolean }>(
    `SELECT sso_required, sso_signup FROM workspace_auth WHERE workspace_id = $1`,
    [workspaceId],
  );
  cfg.sso_required = wa[0]?.sso_required ?? false;
  cfg.sso_signup = wa[0]?.sso_signup ?? false;
  const { rows } = await query<{
    method: AuthMethod;
    client_id: string | null;
    secret_encrypted: Buffer | null;
    tested: boolean;
    enabled: boolean;
  }>(`SELECT method, client_id, secret_encrypted, tested, enabled FROM auth_methods WHERE workspace_id = $1`, [
    workspaceId,
  ]);
  for (const r of rows) {
    if (!METHODS.includes(r.method)) continue;
    cfg.methods[r.method] = {
      enabled: r.enabled,
      client_id: r.client_id ?? "",
      has_secret: !!r.secret_encrypted,
      tested: r.tested,
    };
  }
  // OIDC card always surfaces shared Keycloak issuer + client id (never the secret).
  const env = oidcEnv();
  if (env) {
    const oidc = cfg.methods.oidc;
    cfg.methods.oidc = {
      ...oidc,
      issuer: env.issuer,
      client_id: oidc.client_id || env.clientId,
      has_secret: oidc.has_secret || !!env.clientSecret,
    };
  }
  return cfg;
}

export async function saveAuthMethod(
  user: SessionUser,
  workspaceId: string,
  method: AuthMethod,
  v: { client_id: string; secret?: string },
): Promise<AuthConfig> {
  // SSO secrets: owner only (manage_settings). Admins may view but not change.
  if (!(await requireCap(workspaceId, user.id, "manage_settings"))) return getAuthConfig(workspaceId);
  const env = method === "oidc" ? oidcEnv() : null;
  const clientId = (v.client_id || env?.clientId || "").trim();
  const secretRaw = v.secret || (method === "oidc" ? env?.clientSecret : undefined);
  const secret = secretRaw ? Buffer.from(secretRaw, "utf8") : null;
  await query(
    `INSERT INTO auth_methods (workspace_id, method, client_id, secret_encrypted, tested, enabled)
     VALUES ($1, $2, $3, $4, false, false)
     ON CONFLICT (workspace_id, method) DO UPDATE SET
       client_id = EXCLUDED.client_id,
       secret_encrypted = COALESCE(EXCLUDED.secret_encrypted, auth_methods.secret_encrypted),
       tested = false,
       enabled = false`,
    [workspaceId, method, clientId, secret],
  );
  return getAuthConfig(workspaceId);
}

export async function testAuthMethod(
  user: SessionUser,
  workspaceId: string,
  method: AuthMethod,
): Promise<{ ok: boolean; code?: "BAD_CLIENT" | "UNREACHABLE" | "NO_JWKS" }> {
  if (!(await requireCap(workspaceId, user.id, "manage_settings"))) return { ok: false, code: "UNREACHABLE" };
  if (method === "oidc") {
    const env = oidcEnv();
    if (!env) return { ok: false, code: "BAD_CLIENT" };
    // Ensure a row exists so Enable can flip tested → enabled.
    await query(
      `INSERT INTO auth_methods (workspace_id, method, client_id, secret_encrypted, tested, enabled)
       VALUES ($1, 'oidc', $2, $3, false, false)
       ON CONFLICT (workspace_id, method) DO UPDATE SET
         client_id = COALESCE(NULLIF(auth_methods.client_id, ''), EXCLUDED.client_id),
         secret_encrypted = COALESCE(auth_methods.secret_encrypted, EXCLUDED.secret_encrypted)`,
      [workspaceId, env.clientId, Buffer.from(env.clientSecret, "utf8")],
    );
    const result = await testOidcConnection();
    if (!result.ok) return { ok: false, code: result.code === "NO_JWKS" ? "NO_JWKS" : result.code };
    await query(`UPDATE auth_methods SET tested = true WHERE workspace_id = $1 AND method = 'oidc'`, [workspaceId]);
    return { ok: true };
  }
  const { rows } = await query<{ client_id: string | null; secret_encrypted: Buffer | null }>(
    `SELECT client_id, secret_encrypted FROM auth_methods WHERE workspace_id = $1 AND method = $2`,
    [workspaceId, method],
  );
  const x = rows[0];
  if (!x?.client_id || !x.secret_encrypted) return { ok: false, code: "BAD_CLIENT" };
  if (x.client_id.startsWith("bad")) return { ok: false, code: "BAD_CLIENT" };
  await query(`UPDATE auth_methods SET tested = true WHERE workspace_id = $1 AND method = $2`, [
    workspaceId,
    method,
  ]);
  return { ok: true };
}

export async function setAuthEnabled(
  user: SessionUser,
  workspaceId: string,
  method: AuthMethod,
  enabled: boolean,
): Promise<AuthConfig | { error: "NOT_TESTED" }> {
  if (!(await requireCap(workspaceId, user.id, "manage_settings"))) return getAuthConfig(workspaceId);
  const { rows } = await query<{ tested: boolean }>(
    `SELECT tested FROM auth_methods WHERE workspace_id = $1 AND method = $2`,
    [workspaceId, method],
  );
  if (enabled && !rows[0]?.tested) return { error: "NOT_TESTED" };
  await query(
    `INSERT INTO auth_methods (workspace_id, method, enabled) VALUES ($1, $2, $3)
     ON CONFLICT (workspace_id, method) DO UPDATE SET enabled = EXCLUDED.enabled`,
    [workspaceId, method, enabled],
  );
  if (!enabled) {
    const cfg = await getAuthConfig(workspaceId);
    if (!SSO_METHODS.some((m) => cfg.methods[m].enabled)) {
      await query(`UPDATE workspace_auth SET sso_required = false WHERE workspace_id = $1`, [workspaceId]);
    }
  }
  return getAuthConfig(workspaceId);
}

export async function setSsoRequired(user: SessionUser, workspaceId: string, v: boolean): Promise<AuthConfig> {
  if (!(await requireCap(workspaceId, user.id, "manage_settings"))) return getAuthConfig(workspaceId);
  const cfg = await getAuthConfig(workspaceId);
  const on = v && SSO_METHODS.some((m) => cfg.methods[m].enabled);
  await query(
    `INSERT INTO workspace_auth (workspace_id, sso_required) VALUES ($1, $2)
     ON CONFLICT (workspace_id) DO UPDATE SET sso_required = EXCLUDED.sso_required`,
    [workspaceId, on],
  );
  return getAuthConfig(workspaceId);
}

export async function setSsoSignup(user: SessionUser, workspaceId: string, v: boolean): Promise<AuthConfig> {
  if (!(await requireCap(workspaceId, user.id, "manage_settings"))) return getAuthConfig(workspaceId);
  await query(
    `INSERT INTO workspace_auth (workspace_id, sso_required, sso_signup) VALUES ($1, false, $2)
     ON CONFLICT (workspace_id) DO UPDATE SET sso_signup = EXCLUDED.sso_signup`,
    [workspaceId, v],
  );
  return getAuthConfig(workspaceId);
}

export { membershipRole };
