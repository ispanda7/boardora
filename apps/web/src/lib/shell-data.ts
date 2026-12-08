/**
 * Client helpers for the workspace shell. They call the /v1 route handlers
 * (home, stars, search) through apiFetch, so errors surface as ApiError.
 */
import { apiFetch } from "./client-fetch";
import type { AttentionItem, PipelineState } from "./home-derive";
import type { MemberRole } from "./workspace";

export type StarObjectType = "board" | "doc";

export type HomeRecent = {
  type: StarObjectType;
  id: string;
  title: string;
  updated_at: string;
  starred: boolean;
  linked_requirements: number;
  thumbnail_svg: string;
  snippet: string[];
  href: string;
};

export type WorkspaceHome = {
  workspace: { id: string; name: string; my_role: MemberRole };
  greeting_name: string;
  counts: { boards: number; docs: number; attention: number };
  pipeline: PipelineState;
  attention: AttentionItem[];
  recent: HomeRecent[];
  starred: Array<{ object_type: StarObjectType; object_id: string; created_at: string }>;
  activity: Array<{
    id: string;
    at: string;
    kind: string;
    title: string;
    href?: string;
    actor?: string;
    role?: string;
    self?: boolean;
  }>;
  team: Array<{ email: string; role: string; user_id: string }>;
  checklist: { done: number; total: number; items: Array<{ id: string; done: boolean }> };
  can: { edit: boolean; send: boolean; manage_members: boolean };
};

export type SearchResult = {
  type: "board" | "doc" | "member" | "action" | (string & {});
  id: string;
  title: string;
  href: string;
  subtitle?: string;
  /** ~80-char body snippet around the match (boards/docs matched by content rather than name). */
  highlight?: string;
};

/** Last home payload per workspace, so a page change does not blank the sidebar. */
const homeCache = new Map<string, WorkspaceHome>();

export function getCachedHome(workspaceId: string): WorkspaceHome | undefined {
  return homeCache.get(workspaceId);
}

/** Requests in flight, so the shell and the page that renders it share one GET. */
const homeInflight = new Map<string, Promise<WorkspaceHome>>();

export function invalidateHome(workspaceId: string): void {
  homeCache.delete(workspaceId);
  homeInflight.delete(workspaceId);
}

function abortError(): Error {
  return new DOMException("Aborted", "AbortError");
}

/**
 * GET /v1/workspaces/:id/home
 * Concurrent callers share one request. `signal` only detaches that caller; it never cancels the shared request.
 */
export function fetchHome(workspaceId: string, signal?: AbortSignal): Promise<WorkspaceHome> {
  let shared = homeInflight.get(workspaceId);
  if (!shared) {
    const p: Promise<WorkspaceHome> = apiFetch<WorkspaceHome>(`/v1/workspaces/${workspaceId}/home`)
      .then((home) => {
        // Skip stale responses: invalidateHome() removed this request from the map.
        if (homeInflight.get(workspaceId) === p) homeCache.set(workspaceId, home);
        return home;
      })
      .finally(() => {
        if (homeInflight.get(workspaceId) === p) homeInflight.delete(workspaceId);
      });
    homeInflight.set(workspaceId, p);
    shared = p;
  }
  if (!signal) return shared;
  const request = shared;
  return new Promise<WorkspaceHome>((resolve, reject) => {
    if (signal.aborted) return reject(abortError());
    const onAbort = () => reject(abortError());
    signal.addEventListener("abort", onAbort, { once: true });
    request.then(
      (v) => {
        signal.removeEventListener("abort", onAbort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener("abort", onAbort);
        reject(e);
      },
    );
  });
}

/**
 * Star (`starred = true`) or unstar an object for the current user.
 * POST /v1/workspaces/:id/stars, DELETE /v1/workspaces/:id/stars?object_type&object_id
 */
export async function toggleStar(
  workspaceId: string,
  objectType: StarObjectType,
  objectId: string,
  starred: boolean,
): Promise<void> {
  const base = `/v1/workspaces/${workspaceId}/stars`;
  if (starred) {
    await apiFetch(base, { method: "POST", body: JSON.stringify({ object_type: objectType, object_id: objectId }) });
  } else {
    const qs = new URLSearchParams({ object_type: objectType, object_id: objectId });
    await apiFetch(`${base}?${qs.toString()}`, { method: "DELETE" });
  }
  invalidateHome(workspaceId);
}

/** GET /v1/workspaces/:id/search?q= */
export async function searchWorkspace(workspaceId: string, q: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const term = q.trim();
  if (!term) return [];
  const res = await apiFetch<{ results: SearchResult[] }>(
    `/v1/workspaces/${workspaceId}/search?q=${encodeURIComponent(term)}`,
    { signal },
  );
  return res.results;
}

/** Sidebar-shaped data from a home payload. Starred is limited to what `recent` carries titles for. */
export function homeToShellData(home: WorkspaceHome) {
  const items = home.recent.map((r) => ({ type: r.type, id: r.id, title: r.title, href: r.href, starred: r.starred }));
  return {
    counts: home.counts,
    attentionCount: home.counts.attention,
    recent: items.map(({ type, id, title, href }) => ({ type, id, title, href })),
    starred: items.filter((i) => i.starred).map(({ type, id, title, href }) => ({ type, id, title, href })),
  };
}
