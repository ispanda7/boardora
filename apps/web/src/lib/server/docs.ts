import type { JSONContent } from "@tiptap/react";
import type { Doc, DocVersion } from "../docs";
import { query, withClient } from "../db";
import { diffDocs, type DocDiff } from "../doc-diff";
import { docTemplate, type DocTemplateId } from "../doc-templates";
import { checkImage, type ImageProblem } from "../image-upload";
import { uuid } from "../ids";
import { docSearchText } from "../search-text";
import type { SessionUser } from "../session";
import { resetCollabState } from "./collab-state";
import { buildStorageKey, putObject } from "./storage";
import { can } from "../permissions";
import { membershipRole } from "./workspaces";

type Node = {
  type?: string;
  text?: string;
  attrs?: { object_id?: string | null; ref_id?: string | null; ref_type?: string; type?: string; label?: string };
  content?: Node[];
};

const BLOCKS = new Set(["paragraph", "heading", "codeBlock", "blockquote", "taskItem", "listItem", "image"]);

function textOf(n: Node): string {
  return (n.text ?? "") + (n.content ?? []).map(textOf).join("");
}

async function syncDocRefs(workspaceId: string, docId: string, content: JSONContent) {
  const { rows: old } = await query<{ object_id: string }>(
    `SELECT object_id FROM object_refs WHERE workspace_id = $1 AND container_id = $2 AND kind = 'doc'`,
    [workspaceId, docId],
  );
  if (old.length) {
    await query(`DELETE FROM object_links WHERE workspace_id = $1 AND from_object = ANY($2::uuid[])`, [
      workspaceId,
      old.map((o) => o.object_id),
    ]);
  }
  await query(`DELETE FROM object_refs WHERE workspace_id = $1 AND container_id = $2 AND kind = 'doc'`, [
    workspaceId,
    docId,
  ]);

  const walk = async (n: Node, parentBlockId: string | null) => {
    let blockId = parentBlockId;
    const id = n.attrs?.object_id ?? null;
    if (n.type && BLOCKS.has(n.type) && id) {
      blockId = id;
      const label = (n.type === "image" ? "image" : textOf(n)).trim().slice(0, 60) || n.type;
      await query(
        `INSERT INTO object_refs (workspace_id, object_id, kind, container_id, label)
         VALUES ($1, $2, 'doc', $3, $4)
         ON CONFLICT (workspace_id, object_id) DO UPDATE SET label = EXCLUDED.label, container_id = EXCLUDED.container_id`,
        [workspaceId, id, docId, label],
      );
    }
    const toId = n.attrs?.ref_id ?? n.attrs?.object_id;
    if (n.type === "reference" && toId && blockId) {
      await query(
        `INSERT INTO object_links (workspace_id, from_object, to_object)
         VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [workspaceId, blockId, toId],
      );
    }
    for (const c of n.content ?? []) await walk(c, blockId);
  };
  await walk(content as Node, null);
}

export async function listDocs(user: SessionUser, workspaceId: string): Promise<Omit<Doc, "content">[]> {
  if (!(await membershipRole(workspaceId, user.id))) return [];
  const { rows } = await query<{ id: string; workspace_id: string; title: string; revision: number }>(
    `SELECT id, workspace_id, title, revision FROM docs WHERE workspace_id = $1 ORDER BY updated_at DESC`,
    [workspaceId],
  );
  return rows;
}

/**
 * Create a doc. `template` (blank | prd | spec | meeting) seeds the content; an empty `title` falls back
 * to the template's default title. `content` (used by import) overrides the template.
 */
export async function createDoc(
  user: SessionUser,
  workspaceId: string,
  title: string,
  template?: DocTemplateId,
  content?: JSONContent,
): Promise<Doc | null> {
  const role = await membershipRole(workspaceId, user.id);
  if (!role || !can(role, "edit")) return null;
  const id = uuid();
  const tpl = docTemplate(template ?? "blank");
  const body: JSONContent = content ?? tpl.content;
  const name = (title.trim() || tpl.title).slice(0, 120);
  await query(
    `INSERT INTO docs (id, workspace_id, title, content, revision, search_text) VALUES ($1, $2, $3, $4::jsonb, 0, $5)`,
    [id, workspaceId, name, JSON.stringify(body), docSearchText(name, body)],
  );
  if (template || content) await syncDocRefs(workspaceId, id, body);
  return getDoc(user, id);
}

export async function getDoc(user: SessionUser, id: string): Promise<Doc | null> {
  const { rows } = await query<{
    id: string;
    workspace_id: string;
    title: string;
    content: JSONContent;
    revision: number;
  }>(`SELECT id, workspace_id, title, content, revision FROM docs WHERE id = $1`, [id]);
  const r = rows[0];
  if (!r) return null;
  if (!(await membershipRole(r.workspace_id, user.id))) return null;
  return r;
}

export type DocSaveFields = {
  content?: JSONContent;
  title?: string;
};

export async function saveDoc(
  user: SessionUser,
  id: string,
  fields: DocSaveFields,
  baseRevision: number,
): Promise<{ revision: number } | { conflict: true; revision: number }> {
  if (fields.content === undefined && fields.title === undefined) {
    throw new Error("bad request");
  }
  return withClient(async (c) => {
    await c.query("BEGIN");
    const { rows } = await c.query<{ workspace_id: string; revision: number; content: JSONContent; title: string }>(
      `SELECT workspace_id, revision, content, title FROM docs WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const d = rows[0];
    if (!d) {
      await c.query("ROLLBACK");
      throw new Error("not found");
    }
    const role = await membershipRole(d.workspace_id, user.id);
    if (!role || !can(role, "edit")) {
      await c.query("ROLLBACK");
      throw new Error("forbidden");
    }
    // Title-only must not 409 when collab bumps content revision under the client.
    const metaOnly = fields.content === undefined;
    if (!metaOnly && baseRevision !== d.revision) {
      await c.query("ROLLBACK");
      return { conflict: true as const, revision: d.revision };
    }
    const next = d.revision + 1;
    const content = fields.content ?? d.content;
    const title =
      fields.title !== undefined ? fields.title.trim().slice(0, 120) || d.title : d.title;
    await c.query(
      `UPDATE docs SET content = $1::jsonb, title = $2, revision = $3, search_text = $4, updated_at = now() WHERE id = $5`,
      [JSON.stringify(content), title, next, docSearchText(title, content), id],
    );
    if (fields.content !== undefined) {
      await c.query(
        `INSERT INTO doc_versions (id, doc_id, revision, content, editor) VALUES ($1, $2, $3, $4::jsonb, $5)`,
        [uuid(), id, next, JSON.stringify(content), user.id],
      );
    }
    await c.query("COMMIT");
    if (fields.content !== undefined) await syncDocRefs(d.workspace_id, id, content);
    return { revision: next };
  });
}

/*
 * Revisions: doc_versions is the revision store (one row per content save). Restore never rewrites
 * history; it saves the old content as a NEW revision through saveDoc.
 */

async function docWorkspace(id: string): Promise<{ workspace_id: string; revision: number; content: JSONContent } | null> {
  const { rows } = await query<{ workspace_id: string; revision: number; content: JSONContent }>(
    `SELECT workspace_id, revision, content FROM docs WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function listDocVersions(user: SessionUser, docId: string): Promise<DocVersion[] | null> {
  const d = await docWorkspace(docId);
  if (!d || !(await membershipRole(d.workspace_id, user.id))) return null;
  const { rows } = await query<{ id: string; revision: number; created_at: Date; editor_email: string }>(
    `SELECT v.id, v.revision, v.created_at, u.email AS editor_email
     FROM doc_versions v JOIN users u ON u.id = v.editor
     WHERE v.doc_id = $1 ORDER BY v.created_at DESC, v.revision DESC LIMIT 500`,
    [docId],
  );
  return rows.map((r) => ({
    id: r.id,
    revision: r.revision,
    at: new Date(r.created_at).toISOString(),
    editor: r.editor_email,
  }));
}

export async function getDocVersion(
  user: SessionUser,
  docId: string,
  versionId: string,
): Promise<(DocVersion & { content: JSONContent }) | null> {
  const d = await docWorkspace(docId);
  if (!d || !(await membershipRole(d.workspace_id, user.id))) return null;
  const { rows } = await query<{
    id: string;
    revision: number;
    created_at: Date;
    editor_email: string;
    content: JSONContent;
  }>(
    `SELECT v.id, v.revision, v.created_at, u.email AS editor_email, v.content
     FROM doc_versions v JOIN users u ON u.id = v.editor
     WHERE v.doc_id = $1 AND v.id = $2`,
    [docId, versionId],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    revision: r.revision,
    at: new Date(r.created_at).toISOString(),
    editor: r.editor_email,
    content: r.content,
  };
}

export async function restoreDocVersion(
  user: SessionUser,
  docId: string,
  versionId: string,
): Promise<{ revision: number } | { error: "not_found" | "forbidden" | "conflict"; revision?: number }> {
  const d = await docWorkspace(docId);
  if (!d) return { error: "not_found" };
  const role = await membershipRole(d.workspace_id, user.id);
  if (!role) return { error: "not_found" };
  if (!can(role, "edit")) return { error: "forbidden" };
  const v = await getDocVersion(user, docId, versionId);
  if (!v) return { error: "not_found" };
  try {
    const res = await saveDoc(user, docId, { content: v.content }, d.revision);
    if ("conflict" in res) return { error: "conflict", revision: res.revision };
    await resetCollabState("doc", docId);
    return { revision: res.revision };
  } catch (e) {
    if ((e as Error).message === "forbidden") return { error: "forbidden" };
    if ((e as Error).message === "not found") return { error: "not_found" };
    throw e;
  }
}

/** Diff two revisions of one doc (`a` older, `b` newer). Either id may be the literal "current". */
export async function diffDocVersions(
  user: SessionUser,
  docId: string,
  a: string,
  b: string,
): Promise<DocDiff | null> {
  const d = await docWorkspace(docId);
  if (!d || !(await membershipRole(d.workspace_id, user.id))) return null;
  const load = async (ref: string): Promise<JSONContent | null> => {
    if (ref === "current") return d.content;
    return (await getDocVersion(user, docId, ref))?.content ?? null;
  };
  const [ca, cb] = await Promise.all([load(a), load(b)]);
  if (!ca || !cb) return null;
  return diffDocs(ca, cb);
}

function sniffType(buf: Buffer): string | null {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 6 && buf.toString("ascii", 0, 6) === "GIF87a") return "image/gif";
  if (buf.length >= 6 && buf.toString("ascii", 0, 6) === "GIF89a") return "image/gif";
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP")
    return "image/webp";
  if (buf.length >= 5 && buf.toString("utf8", 0, 5).toLowerCase().includes("<svg")) return "image/svg+xml";
  return null;
}

export async function uploadImage(
  user: SessionUser,
  workspaceId: string,
  file: File,
): Promise<{ url: string } | { problem: ImageProblem }> {
  if (!(await membershipRole(workspaceId, user.id))) return { problem: "IMAGE_TYPE" };
  const problem = checkImage(file);
  if (problem) return { problem };
  const buf = Buffer.from(await file.arrayBuffer());
  const sniffed = sniffType(buf);
  if (!sniffed || sniffed === "image/svg+xml") return { problem: "IMAGE_TYPE" };
  const id = uuid();
  const ext = sniffed.split("/")[1] === "jpeg" ? "jpg" : sniffed.split("/")[1];
  const key = buildStorageKey(workspaceId, id, ext!);
  // putObject falls back to local if MinIO/S3 fails; never logs keys.
  const driver = await putObject(key, buf, sniffed);
  await query(
    `INSERT INTO images (id, workspace_id, content_type, byte_size, storage_key, storage_driver)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [id, workspaceId, sniffed, buf.length, key, driver],
  );
  return { url: `/v1/images/${id}` };
}
