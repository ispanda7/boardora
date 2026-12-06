import type { JSONContent } from "@tiptap/react";
import type { Doc } from "../docs";
import { query, withClient } from "../db";
import { checkImage, type ImageProblem } from "../image-upload";
import { uuid } from "../ids";
import type { SessionUser } from "../session";
import { buildStorageKey, putObject } from "./storage";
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

export async function createDoc(user: SessionUser, workspaceId: string, title: string): Promise<Doc | null> {
  const role = await membershipRole(workspaceId, user.id);
  if (!role || (role !== "owner" && role !== "editor" && role !== "agent")) return null;
  const id = uuid();
  const content: JSONContent = { type: "doc", content: [{ type: "paragraph", attrs: { object_id: uuid() } }] };
  await query(
    `INSERT INTO docs (id, workspace_id, title, content, revision) VALUES ($1, $2, $3, $4::jsonb, 0)`,
    [id, workspaceId, title.trim(), JSON.stringify(content)],
  );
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
    if (!role || (role !== "owner" && role !== "editor" && role !== "agent")) {
      await c.query("ROLLBACK");
      throw new Error("forbidden");
    }
    if (baseRevision !== d.revision) {
      await c.query("ROLLBACK");
      return { conflict: true as const, revision: d.revision };
    }
    const next = d.revision + 1;
    const content = fields.content ?? d.content;
    const title =
      fields.title !== undefined ? fields.title.trim().slice(0, 120) || d.title : d.title;
    await c.query(`UPDATE docs SET content = $1::jsonb, title = $2, revision = $3, updated_at = now() WHERE id = $4`, [
      JSON.stringify(content),
      title,
      next,
      id,
    ]);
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
