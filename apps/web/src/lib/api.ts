/**
 * Workspace API client. Talks to /v1 route handlers backed by Postgres.
 * Fake data only (example.com). Nothing from LPN or customers.
 */
import { emptyConfig, type AuthConfig, type AuthMethod } from "./auth-config";
import { apiFetch, ApiError } from "./client-fetch";
import type { InviteRole, MemberRole, NameProblem } from "./workspace";

export type Member = { email: string; role: MemberRole; joined_at: string | null; invite_expires_at: string | null };
export type Workspace = { id: string; name: string; my_role: MemberRole; members: Member[] };
export type InviteInfo = { workspace_name: string; inviter: string; role: InviteRole; expires_at: string; joined: boolean };

export interface WorkspaceApi {
  list(): Promise<Workspace[]>;
  get(id: string): Promise<Workspace | null>;
  create(name: string): Promise<{ ok: true; workspace: Workspace } | { ok: false; problem: NameProblem }>;
  invite(id: string, emails: string[], role: InviteRole): Promise<{ sent: number; skipped: string[] }>;
  inviteInfo(token: string): Promise<InviteInfo | null>;
  setRole(id: string, email: string, role: InviteRole): Promise<boolean>;
  /** Owner only. Rejects with ApiError (409 LAST_OWNER, 403 FORBIDDEN, 404 NOT_FOUND). */
  removeMember(id: string, email: string): Promise<void>;
  /** Owner only. Deletes a pending invite. */
  revokeInvite(id: string, email: string): Promise<void>;
  /** Owner only. Issues a fresh invite with a new 7-day expiry. */
  resendInvite(id: string, email: string): Promise<void>;
  /** Owner only. */
  rename(id: string, name: string): Promise<{ ok: true } | { ok: false; problem: NameProblem }>;
  getAuthConfig(id: string): Promise<AuthConfig>;
  saveMethod(id: string, m: AuthMethod, v: { client_id: string; secret?: string }): Promise<AuthConfig>;
  testMethod(id: string, m: AuthMethod): Promise<{ ok: boolean; code?: "BAD_CLIENT" | "UNREACHABLE" }>;
  setEnabled(id: string, m: AuthMethod, enabled: boolean): Promise<AuthConfig | { error: "NOT_TESTED" }>;
  setSsoRequired(id: string, v: boolean): Promise<AuthConfig>;
  accept(token: string): Promise<{ workspace_id: string } | null>;
  login(email: string, password: string, opts?: { remember?: boolean; workspace_id?: string }): Promise<{ ok: true } | { ok: false; code: string }>;
  logout(): Promise<void>;
  me(): Promise<{ id: string; email: string } | null>;
}

export const workspaceApi: WorkspaceApi = {
  list: () => apiFetch<Workspace[]>("/v1/workspaces"),
  async get(id) {
    try {
      return await apiFetch<Workspace>(`/v1/workspaces/${id}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
  async create(name) {
    const res = await fetch("/v1/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ name }),
    });
    const body = (await res.json()) as { ok: true; workspace: Workspace } | { ok: false; problem: NameProblem };
    if (!res.ok && "problem" in body) return body;
    if (!res.ok) throw new ApiError(res.status, "ERROR");
    return body;
  },
  invite: (id, emails, role) =>
    apiFetch(`/v1/workspaces/${id}/invite`, { method: "POST", body: JSON.stringify({ emails, role }) }),
  async inviteInfo(token) {
    try {
      return await apiFetch<InviteInfo>(`/v1/invites/${token}`);
    } catch {
      return null;
    }
  },
  async setRole(id, email, role) {
    const r = await apiFetch<{ ok: boolean }>(`/v1/workspaces/${id}/members/role`, {
      method: "POST",
      body: JSON.stringify({ email, role }),
    });
    return r.ok;
  },
  async removeMember(id, email) {
    await apiFetch(`/v1/workspaces/${id}/members/remove`, { method: "POST", body: JSON.stringify({ email }) });
  },
  async revokeInvite(id, email) {
    await apiFetch(`/v1/workspaces/${id}/invites/revoke`, { method: "POST", body: JSON.stringify({ email }) });
  },
  async resendInvite(id, email) {
    await apiFetch(`/v1/workspaces/${id}/invites/resend`, { method: "POST", body: JSON.stringify({ email }) });
  },
  async rename(id, name) {
    const res = await fetch(`/v1/workspaces/${id}/rename`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ name }),
    });
    const body = (await res.json().catch(() => null)) as { ok: true } | { ok: false; problem: NameProblem } | { error?: string } | null;
    if (body && "ok" in body) return body;
    throw new ApiError(res.status, (body && "error" in body && body.error) || "ERROR");
  },
  getAuthConfig: (id) => apiFetch<AuthConfig>(`/v1/workspaces/${id}/auth`),
  saveMethod: (id, m, v) =>
    apiFetch(`/v1/workspaces/${id}/auth`, {
      method: "POST",
      body: JSON.stringify({ action: "save", method: m, ...v }),
    }),
  testMethod: (id, m) =>
    apiFetch(`/v1/workspaces/${id}/auth`, { method: "POST", body: JSON.stringify({ action: "test", method: m }) }),
  setEnabled: (id, m, enabled) =>
    apiFetch(`/v1/workspaces/${id}/auth`, {
      method: "POST",
      body: JSON.stringify({ action: "enable", method: m, enabled }),
    }),
  setSsoRequired: (id, v) =>
    apiFetch(`/v1/workspaces/${id}/auth`, {
      method: "POST",
      body: JSON.stringify({ action: "sso", sso_required: v }),
    }),
  async accept(token) {
    try {
      return await apiFetch<{ workspace_id: string }>(`/v1/invites/${token}`, { method: "POST" });
    } catch {
      return null;
    }
  },
  async login(email, password, opts) {
    try {
      await apiFetch("/v1/login", {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
          remember: opts?.remember !== false,
          workspace_id: opts?.workspace_id,
        }),
      });
      return { ok: true as const };
    } catch (e) {
      return { ok: false as const, code: e instanceof ApiError ? e.code : "ERROR" };
    }
  },
  logout: () => apiFetch("/v1/logout", { method: "POST" }),
  async me() {
    try {
      return await apiFetch("/v1/me");
    } catch {
      return null;
    }
  },
};

export { emptyConfig };
