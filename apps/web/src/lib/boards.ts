/** Board API client (docs/api-contract-e2.md). Backed by /v1 handlers. */
import { apiFetch, ApiError } from "./client-fetch";
import { boardSaveBody, type BoardSaveInput } from "./save-body";

export type BoardScene = { elements: readonly Record<string, unknown>[]; appState?: Record<string, unknown> };
export type BoardVersion = { id: string; at: string; editor: string; kind: "auto" | "manual" };
export type Board = {
  id: string;
  workspace_id: string;
  name: string;
  description: string;
  scene: BoardScene;
  revision: number;
  versions: BoardVersion[];
};

export type BoardSaveResult = { revision: number } | { conflict: true; revision: number };

export interface BoardApi {
  list(workspaceId: string): Promise<Omit<Board, "scene">[]>;
  create(workspaceId: string, v: { name: string; description: string }): Promise<Board>;
  get(id: string): Promise<Board | null>;
  save(id: string, input: BoardSaveInput): Promise<BoardSaveResult>;
}

export const boardApi: BoardApi = {
  list: (w) => apiFetch(`/v1/workspaces/${w}/boards`),
  create: (w, v) => apiFetch(`/v1/workspaces/${w}/boards`, { method: "POST", body: JSON.stringify(v) }),
  async get(id) {
    try {
      return await apiFetch<Board>(`/v1/boards/${id}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
  async save(id, input) {
    const res = await fetch(`/v1/boards/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(boardSaveBody(input)),
    });
    const body = (await res.json()) as { revision: number; conflict?: boolean };
    if (res.status === 409 || body.conflict) return { conflict: true as const, revision: body.revision };
    if (!res.ok) throw new Error("network");
    return { revision: body.revision };
  },
};
