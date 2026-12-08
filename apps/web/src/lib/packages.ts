import { apiFetch, ApiError } from "./client-fetch";
import type { BoardScene } from "./boards";
import type { JSONContent } from "@tiptap/react";

export type PackageItem = { type: "board" | "doc"; id: string; revision: number };
export type Criterion = { id: string; text: string; object_id?: string };

export type PackagePreview =
  | { type: "board"; id: string; name: string; revision: number; scene: BoardScene }
  | { type: "doc"; id: string; title: string; revision: number; content: JSONContent };

export type ContextPackage = {
  id: string;
  workspace_id: string;
  manifest: {
    schema_version: 1;
    workspace_id: string;
    items: PackageItem[];
    criteria: Criterion[];
    objects: { object_id: string; kind: string; label: string | null; container_id: string }[];
  };
  content_hash: string;
  item_names?: Record<string, string>;
  preview?: PackagePreview | null;
};

export type PackageCompare = {
  previous: { id: string; content_hash: string; items: PackageItem[] };
  hash_equal: boolean;
  added: PackageItem[];
  removed: PackageItem[];
  revision_changed: { id: string; type: "board" | "doc"; from: number; to: number }[];
};

export type RunResult = {
  id: string;
  package_id: string;
  workspace_id: string;
  status: string;
  result: {
    criteria: { id: string; text: string; status: "passed" | "no_evidence"; evidence: string | null }[];
    hash: string;
  };
};

export const packageApi = {
  create(workspaceId: string, items: PackageItem[], criteria?: Criterion[]) {
    return apiFetch<{ id: string; manifest: ContextPackage["manifest"]; content_hash: string }>(
      `/v1/workspaces/${workspaceId}/packages`,
      { method: "POST", body: JSON.stringify({ items, criteria }) },
    );
  },
  get(id: string) {
    return apiFetch<ContextPackage>(`/v1/packages/${id}`);
  },
  async compareLast(id: string) {
    try {
      return await apiFetch<PackageCompare>(`/v1/packages/${id}/compare-last`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
  /** Diff of package `id` against any other package `otherId` in the same workspace. null = not found. */
  async compare(id: string, otherId: string) {
    try {
      return await apiFetch<PackageCompare>(`/v1/packages/${id}/compare?other=${encodeURIComponent(otherId)}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
  async send(id: string) {
    try {
      return await apiFetch<{ id: string }>(`/v1/packages/${id}/runs`, { method: "POST" });
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw e;
    }
  },
  getRun(id: string) {
    return apiFetch<RunResult>(`/v1/runs/${id}`);
  },
};
