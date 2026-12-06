/** Doc API client (docs/api-contract-e2.md). Backed by /v1 handlers. */
import type { JSONContent } from "@tiptap/react";
import { ApiError, apiFetch } from "./client-fetch";
import type { ImageProblem } from "./image-upload";
import { docSaveBody, type DocSaveInput } from "./save-body";

export type Doc = { id: string; workspace_id: string; title: string; content: JSONContent; revision: number };

export type DocSaveResult = { revision: number } | { conflict: true; revision: number };

export type DocComment = {
  id: string;
  doc_id: string;
  author_id: string;
  author_email: string;
  body: string;
  created_at: string;
  resolved_at: string | null;
};

export interface DocApi {
  list(workspaceId: string): Promise<Omit<Doc, "content">[]>;
  create(workspaceId: string, title: string): Promise<Doc>;
  get(id: string): Promise<Doc | null>;
  save(id: string, input: DocSaveInput): Promise<DocSaveResult>;
  uploadImage(workspaceId: string, file: File): Promise<{ url: string } | { problem: ImageProblem }>;
  listComments(docId: string): Promise<DocComment[]>;
  createComment(docId: string, body: string): Promise<DocComment>;
  resolveComment(docId: string, commentId: string): Promise<DocComment>;
  deleteComment(docId: string, commentId: string): Promise<void>;
}

export const docApi: DocApi = {
  list: (w) => apiFetch(`/v1/workspaces/${w}/docs`),
  create: (w, title) => apiFetch(`/v1/workspaces/${w}/docs`, { method: "POST", body: JSON.stringify({ title }) }),
  async get(id) {
    try {
      return await apiFetch<Doc>(`/v1/docs/${id}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
  async save(id, input) {
    const res = await fetch(`/v1/docs/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(docSaveBody(input)),
    });
    const body = (await res.json()) as { revision: number; conflict?: boolean };
    if (res.status === 409 || body.conflict) return { conflict: true as const, revision: body.revision };
    if (!res.ok) throw new Error("network");
    return { revision: body.revision };
  },
  async uploadImage(workspaceId, file) {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/v1/workspaces/${workspaceId}/images`, { method: "POST", body: fd, credentials: "same-origin" });
    const body = (await res.json()) as { url?: string; problem?: ImageProblem };
    if (!res.ok) return { problem: body.problem ?? "IMAGE_TYPE" };
    return { url: body.url! };
  },
  listComments: (docId) => apiFetch(`/v1/docs/${docId}/comments`),
  createComment: (docId, body) =>
    apiFetch(`/v1/docs/${docId}/comments`, { method: "POST", body: JSON.stringify({ body }) }),
  resolveComment: (docId, commentId) =>
    apiFetch(`/v1/docs/${docId}/comments/${commentId}/resolve`, { method: "POST", body: "{}" }),
  deleteComment: (docId, commentId) =>
    apiFetch(`/v1/docs/${docId}/comments/${commentId}`, { method: "DELETE" }),
};
