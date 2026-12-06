/** Reference lookup via /v1. */
import { apiFetch } from "./client-fetch";
import type { Resolved, Target } from "./references";

export interface RefApi {
  targets(workspaceId: string): Promise<Target[]>;
  resolve(workspaceId: string, objectIds: string[]): Promise<Record<string, Resolved>>;
}

export const refApi: RefApi = {
  targets: (workspaceId) => apiFetch(`/v1/workspaces/${workspaceId}/refs`),
  resolve: (workspaceId, objectIds) =>
    apiFetch(`/v1/workspaces/${workspaceId}/refs`, {
      method: "POST",
      body: JSON.stringify({ object_ids: objectIds }),
    }),
};
