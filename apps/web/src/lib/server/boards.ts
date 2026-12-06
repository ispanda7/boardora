import type { Board, BoardScene, BoardVersion } from "../boards";
import { boardElementLabel } from "../board-element-label";
import { query, withClient } from "../db";
import { uuid } from "../ids";
import { objectIdOf } from "../object-ids";
import type { SessionUser } from "../session";
import { membershipRole } from "./workspaces";

function mapBoard(r: {
  id: string;
  workspace_id: string;
  name: string;
  description: string;
  scene: BoardScene;
  revision: number;
}, versions: BoardVersion[]): Board {
  return {
    id: r.id,
    workspace_id: r.workspace_id,
    name: r.name,
    description: r.description,
    scene: r.scene,
    revision: r.revision,
    versions,
  };
}

async function versionsOf(boardId: string): Promise<BoardVersion[]> {
  const { rows } = await query<{
    id: string;
    created_at: Date;
    editor_email: string;
    kind: "auto" | "manual";
  }>(
    `SELECT v.id, v.created_at, u.email AS editor_email, v.kind
     FROM board_versions v JOIN users u ON u.id = v.editor
     WHERE v.board_id = $1 ORDER BY v.created_at`,
    [boardId],
  );
  return rows.map((v) => ({
    id: v.id,
    at: new Date(v.created_at).toISOString(),
    editor: v.editor_email,
    kind: v.kind,
  }));
}

export async function listBoards(user: SessionUser, workspaceId: string): Promise<Omit<Board, "scene">[]> {
  if (!(await membershipRole(workspaceId, user.id))) return [];
  const { rows } = await query<{
    id: string;
    workspace_id: string;
    name: string;
    description: string;
    revision: number;
  }>(`SELECT id, workspace_id, name, description, revision FROM boards WHERE workspace_id = $1 ORDER BY updated_at DESC`, [
    workspaceId,
  ]);
  const out: Omit<Board, "scene">[] = [];
  for (const r of rows) {
    out.push({ ...r, versions: await versionsOf(r.id) });
  }
  return out;
}

export async function createBoard(
  user: SessionUser,
  workspaceId: string,
  v: { name: string; description: string },
): Promise<Board | null> {
  const role = await membershipRole(workspaceId, user.id);
  if (!role || (role !== "owner" && role !== "editor" && role !== "agent")) return null;
  const id = uuid();
  const scene: BoardScene = { elements: [], appState: { viewBackgroundColor: "#F7F8FA" } };
  await query(
    `INSERT INTO boards (id, workspace_id, name, description, scene, revision)
     VALUES ($1, $2, $3, $4, $5::jsonb, 0)`,
    [id, workspaceId, v.name.trim(), v.description.trim(), JSON.stringify(scene)],
  );
  return getBoard(user, id);
}

export async function getBoard(user: SessionUser, id: string): Promise<Board | null> {
  const { rows } = await query<{
    id: string;
    workspace_id: string;
    name: string;
    description: string;
    scene: BoardScene;
    revision: number;
  }>(`SELECT id, workspace_id, name, description, scene, revision FROM boards WHERE id = $1`, [id]);
  const r = rows[0];
  if (!r) return null;
  if (!(await membershipRole(r.workspace_id, user.id))) return null;
  return mapBoard(r, await versionsOf(id));
}

export type BoardSaveFields = {
  scene?: BoardScene;
  name?: string;
  description?: string;
};

export async function saveBoard(
  user: SessionUser,
  id: string,
  fields: BoardSaveFields,
  baseRevision: number,
): Promise<{ revision: number } | { conflict: true; revision: number }> {
  if (fields.scene === undefined && fields.name === undefined && fields.description === undefined) {
    throw new Error("bad request");
  }
  return withClient(async (c) => {
    await c.query("BEGIN");
    const { rows } = await c.query<{
      workspace_id: string;
      revision: number;
      scene: BoardScene;
      name: string;
      description: string;
    }>(`SELECT workspace_id, revision, scene, name, description FROM boards WHERE id = $1 FOR UPDATE`, [id]);
    const b = rows[0];
    if (!b) {
      await c.query("ROLLBACK");
      throw new Error("not found");
    }
    const role = await membershipRole(b.workspace_id, user.id);
    if (!role || (role !== "owner" && role !== "editor" && role !== "agent")) {
      await c.query("ROLLBACK");
      throw new Error("forbidden");
    }
    if (baseRevision !== b.revision) {
      await c.query("ROLLBACK");
      return { conflict: true as const, revision: b.revision };
    }

    const next = b.revision + 1;
    const scene = fields.scene ?? b.scene;
    const name =
      fields.name !== undefined
        ? fields.name.trim().slice(0, 80) || b.name
        : b.name;
    const description = fields.description !== undefined ? fields.description : b.description;

    await c.query(
      `UPDATE boards SET scene = $1::jsonb, name = $2, description = $3, revision = $4, updated_at = now() WHERE id = $5`,
      [JSON.stringify(scene), name, description, next, id],
    );

    if (fields.scene !== undefined) {
      const { rows: last } = await c.query<{ created_at: Date }>(
        `SELECT created_at FROM board_versions WHERE board_id = $1 ORDER BY created_at DESC LIMIT 1`,
        [id],
      );
      const needSnap = !last[0] || Date.now() - new Date(last[0].created_at).getTime() >= 300_000;
      if (needSnap) {
        await c.query(
          `INSERT INTO board_versions (id, board_id, revision, scene, editor, kind)
           VALUES ($1, $2, $3, $4::jsonb, $5, 'auto')`,
          [uuid(), id, next, JSON.stringify(scene), user.id],
        );
      }

      await c.query(
        `DELETE FROM object_refs WHERE workspace_id = $1 AND container_id = $2 AND kind = 'board'`,
        [b.workspace_id, id],
      );
      const els = (scene.elements ?? []) as Parameters<typeof boardElementLabel>[0][];
      for (const el of els) {
        const oid = objectIdOf(el as never);
        if (!oid || (el as { isDeleted?: boolean }).isDeleted) continue;
        const label = boardElementLabel(el, els);
        await c.query(
          `INSERT INTO object_refs (workspace_id, object_id, kind, container_id, label)
           VALUES ($1, $2, 'board', $3, $4)
           ON CONFLICT (workspace_id, object_id) DO UPDATE SET label = EXCLUDED.label, container_id = EXCLUDED.container_id`,
          [b.workspace_id, oid, id, label],
        );
      }
    }

    await c.query("COMMIT");
    return { revision: next };
  });
}

export async function incomingRefs(user: SessionUser, workspaceId: string, objectId: string) {
  if (!(await membershipRole(workspaceId, user.id))) return [];
  const { rows } = await query<{ from_object: string; label: string | null; kind: string; container_id: string }>(
    `SELECT l.from_object, r.label, r.kind, r.container_id
     FROM object_links l
     LEFT JOIN object_refs r ON r.workspace_id = l.workspace_id AND r.object_id = l.from_object
     WHERE l.workspace_id = $1 AND l.to_object = $2`,
    [workspaceId, objectId],
  );
  return rows.map((r) => ({
    object_id: r.from_object,
    label: r.label ?? r.from_object,
    kind: r.kind,
    container_id: r.container_id,
  }));
}
