import type { DocComment } from "../docs";
import { query } from "../db";
import { uuid } from "../ids";
import type { SessionUser } from "../session";
import { membershipRole } from "./workspaces";

function mapComment(r: {
  id: string;
  doc_id: string;
  author_id: string;
  author_email: string;
  body: string;
  created_at: Date;
  resolved_at: Date | null;
}): DocComment {
  return {
    id: r.id,
    doc_id: r.doc_id,
    author_id: r.author_id,
    author_email: r.author_email,
    body: r.body,
    created_at: new Date(r.created_at).toISOString(),
    resolved_at: r.resolved_at ? new Date(r.resolved_at).toISOString() : null,
  };
}

async function docWorkspace(docId: string): Promise<{ workspace_id: string } | null> {
  const { rows } = await query<{ workspace_id: string }>(`SELECT workspace_id FROM docs WHERE id = $1`, [docId]);
  return rows[0] ?? null;
}

export async function listComments(user: SessionUser, docId: string): Promise<DocComment[] | null> {
  const doc = await docWorkspace(docId);
  if (!doc) return null;
  if (!(await membershipRole(doc.workspace_id, user.id))) return null;
  const { rows } = await query<{
    id: string;
    doc_id: string;
    author_id: string;
    author_email: string;
    body: string;
    created_at: Date;
    resolved_at: Date | null;
  }>(
    `SELECT c.id, c.doc_id, c.author_id, u.email AS author_email, c.body, c.created_at, c.resolved_at
     FROM doc_comments c JOIN users u ON u.id = c.author_id
     WHERE c.doc_id = $1
     ORDER BY c.created_at ASC`,
    [docId],
  );
  return rows.map(mapComment);
}

export async function createComment(
  user: SessionUser,
  docId: string,
  body: string,
): Promise<DocComment | { error: "not_found" | "forbidden" | "bad_request" }> {
  const text = body.trim();
  if (!text || text.length > 2000) return { error: "bad_request" };
  const doc = await docWorkspace(docId);
  if (!doc) return { error: "not_found" };
  const role = await membershipRole(doc.workspace_id, user.id);
  if (!role) return { error: "forbidden" };
  const id = uuid();
  await query(
    `INSERT INTO doc_comments (id, workspace_id, doc_id, author_id, body)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, doc.workspace_id, docId, user.id, text],
  );
  const list = await listComments(user, docId);
  const created = list?.find((c) => c.id === id);
  if (!created) return { error: "not_found" };
  return created;
}

export async function resolveComment(
  user: SessionUser,
  docId: string,
  commentId: string,
): Promise<DocComment | { error: "not_found" | "forbidden" }> {
  const doc = await docWorkspace(docId);
  if (!doc) return { error: "not_found" };
  const role = await membershipRole(doc.workspace_id, user.id);
  if (!role) return { error: "forbidden" };

  const { rows } = await query<{ id: string; author_id: string; resolved_at: Date | null }>(
    `SELECT id, author_id, resolved_at FROM doc_comments WHERE id = $1 AND doc_id = $2`,
    [commentId, docId],
  );
  const c = rows[0];
  if (!c) return { error: "not_found" };
  const canResolve = c.author_id === user.id || role === "owner" || role === "editor";
  if (!canResolve) return { error: "forbidden" };
  if (!c.resolved_at) {
    await query(`UPDATE doc_comments SET resolved_at = now() WHERE id = $1`, [commentId]);
  }
  const list = await listComments(user, docId);
  const updated = list?.find((x) => x.id === commentId);
  if (!updated) return { error: "not_found" };
  return updated;
}

/** Author or workspace owner may delete a comment. */
export function canDeleteComment(authorId: string, userId: string, role: string): boolean {
  return authorId === userId || role === "owner";
}

export async function deleteComment(
  user: SessionUser,
  docId: string,
  commentId: string,
): Promise<{ ok: true } | { error: "not_found" | "forbidden" }> {
  const doc = await docWorkspace(docId);
  if (!doc) return { error: "not_found" };
  const role = await membershipRole(doc.workspace_id, user.id);
  if (!role) return { error: "forbidden" };

  const { rows } = await query<{ id: string; author_id: string }>(
    `SELECT id, author_id FROM doc_comments WHERE id = $1 AND doc_id = $2`,
    [commentId, docId],
  );
  const c = rows[0];
  if (!c) return { error: "not_found" };
  if (!canDeleteComment(c.author_id, user.id, role)) return { error: "forbidden" };
  await query(`DELETE FROM doc_comments WHERE id = $1 AND doc_id = $2`, [commentId, docId]);
  return { ok: true };
}
