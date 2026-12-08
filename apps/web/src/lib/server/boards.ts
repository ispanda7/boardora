import type { PoolClient } from "pg";
import type { Board, BoardScene, BoardVersion } from "../boards";
import { boardElementLabel } from "../board-element-label";
import { query, withClient } from "../db";
import { uuid } from "../ids";
import { isObjectId, objectIdOf } from "../object-ids";
import { boardSearchText } from "../search-text";
import type { SessionUser } from "../session";
import { can } from "../permissions";
import { resetCollabState } from "./collab-state";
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

/*
 * Revisions: board_versions is the revision store (no separate "revisions" table). `revision` mirrors
 * boards.revision at snapshot time. Restore never rewrites history; it saves the old scene as a NEW
 * revision through saveBoard.
 */
async function versionsOf(boardId: string): Promise<BoardVersion[]> {
  const { rows } = await query<{
    id: string;
    revision: number;
    created_at: Date;
    editor_email: string;
    kind: "auto" | "manual";
  }>(
    `SELECT v.id, v.revision, v.created_at, u.email AS editor_email, v.kind
     FROM board_versions v JOIN users u ON u.id = v.editor
     WHERE v.board_id = $1 ORDER BY v.created_at`,
    [boardId],
  );
  return rows.map((v) => ({
    id: v.id,
    revision: v.revision,
    at: new Date(v.created_at).toISOString(),
    editor: v.editor_email,
    kind: v.kind,
  }));
}

export async function listBoardVersions(user: SessionUser, boardId: string): Promise<BoardVersion[] | null> {
  const { rows } = await query<{ workspace_id: string }>(`SELECT workspace_id FROM boards WHERE id = $1`, [boardId]);
  if (!rows[0] || !(await membershipRole(rows[0].workspace_id, user.id))) return null;
  return (await versionsOf(boardId)).reverse();
}

export async function getBoardVersion(
  user: SessionUser,
  boardId: string,
  versionId: string,
): Promise<(BoardVersion & { scene: BoardScene }) | null> {
  const { rows: b } = await query<{ workspace_id: string }>(`SELECT workspace_id FROM boards WHERE id = $1`, [boardId]);
  if (!b[0] || !(await membershipRole(b[0].workspace_id, user.id))) return null;
  const { rows } = await query<{
    id: string;
    revision: number;
    created_at: Date;
    editor_email: string;
    kind: "auto" | "manual";
    scene: BoardScene;
  }>(
    `SELECT v.id, v.revision, v.created_at, u.email AS editor_email, v.kind, v.scene
     FROM board_versions v JOIN users u ON u.id = v.editor
     WHERE v.board_id = $1 AND v.id = $2`,
    [boardId, versionId],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    revision: r.revision,
    at: new Date(r.created_at).toISOString(),
    editor: r.editor_email,
    kind: r.kind,
    scene: r.scene,
  };
}

/** Manual snapshot of the CURRENT scene (does not bump the board revision). */
export async function snapshotBoard(
  user: SessionUser,
  boardId: string,
): Promise<BoardVersion | { error: "not_found" | "forbidden" }> {
  const { rows } = await query<{ workspace_id: string; revision: number; scene: BoardScene }>(
    `SELECT workspace_id, revision, scene FROM boards WHERE id = $1`,
    [boardId],
  );
  const b = rows[0];
  if (!b) return { error: "not_found" };
  const role = await membershipRole(b.workspace_id, user.id);
  if (!role) return { error: "not_found" };
  if (!can(role, "edit")) return { error: "forbidden" };
  const id = uuid();
  await query(
    `INSERT INTO board_versions (id, board_id, revision, scene, editor, kind) VALUES ($1, $2, $3, $4::jsonb, $5, 'manual')`,
    [id, boardId, b.revision, JSON.stringify(b.scene), user.id],
  );
  return { id, revision: b.revision, at: new Date().toISOString(), editor: user.email, kind: "manual" };
}

/** Load a snapshot and save it as a NEW revision (always recorded as a manual version row). */
export async function restoreBoardVersion(
  user: SessionUser,
  boardId: string,
  versionId: string,
): Promise<{ revision: number } | { error: "not_found" | "forbidden" | "conflict"; revision?: number }> {
  const { rows } = await query<{ workspace_id: string; revision: number }>(
    `SELECT workspace_id, revision FROM boards WHERE id = $1`,
    [boardId],
  );
  const b = rows[0];
  if (!b) return { error: "not_found" };
  const role = await membershipRole(b.workspace_id, user.id);
  if (!role) return { error: "not_found" };
  if (!can(role, "edit")) return { error: "forbidden" };
  const v = await getBoardVersion(user, boardId, versionId);
  if (!v) return { error: "not_found" };
  try {
    const res = await saveBoard(user, boardId, { scene: v.scene }, b.revision, { versionKind: "manual" });
    if ("conflict" in res) return { error: "conflict", revision: res.revision };
    await resetCollabState("board", boardId);
    return { revision: res.revision };
  } catch (e) {
    if ((e as Error).message === "forbidden") return { error: "forbidden" };
    if ((e as Error).message === "not found") return { error: "not_found" };
    throw e;
  }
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
  v: { name: string; description: string; scene?: BoardScene },
): Promise<Board | null> {
  const role = await membershipRole(workspaceId, user.id);
  if (!role || !can(role, "edit")) return null;
  const id = uuid();
  const scene: BoardScene = v.scene ?? { elements: [], appState: { viewBackgroundColor: "#F7F8FA" } };
  const name = v.name.trim().slice(0, 80) || "Untitled";
  await query(
    `INSERT INTO boards (id, workspace_id, name, description, scene, revision, search_text)
     VALUES ($1, $2, $3, $4, $5::jsonb, 0, $6)`,
    [id, workspaceId, name, v.description.trim(), JSON.stringify(scene), boardSearchText(name, scene)],
  );
  return getBoard(user, id);
}

/** Create a board from an imported scene (object_ids already ensured) and register its object refs/links. */
export async function importBoard(
  user: SessionUser,
  workspaceId: string,
  v: { name: string; scene: BoardScene },
): Promise<Board | null> {
  const board = await createBoard(user, workspaceId, { name: v.name, description: "", scene: v.scene });
  if (!board) return null;
  await withClient(async (c) => {
    await c.query("BEGIN");
    try {
      await syncBoardRefs(c, workspaceId, board.id, v.scene);
      await c.query("COMMIT");
    } catch (e) {
      await c.query("ROLLBACK").catch(() => undefined);
      throw e;
    }
  });
  return board;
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

/** `customData.ref_id` (or a bare `ref_id`) on a board element, when it is a UUID. */
function elementRefId(el: unknown): string | null {
  const e = el as { customData?: { ref_id?: unknown } | null; ref_id?: unknown };
  const v = e?.customData?.ref_id ?? e?.ref_id;
  return isObjectId(v) ? v : null;
}

/**
 * Rebuild object_refs for a board, and (F-BOARD-5) object_links from every element that carries a
 * ref_id: board element object_id -> ref_id (a doc block or another board object).
 */
async function syncBoardRefs(c: PoolClient, workspaceId: string, boardId: string, scene: BoardScene) {
  const { rows: old } = await c.query(
    `SELECT object_id FROM object_refs WHERE workspace_id = $1 AND container_id = $2 AND kind = 'board'`,
    [workspaceId, boardId],
  );
  if (old.length) {
    await c.query(`DELETE FROM object_links WHERE workspace_id = $1 AND from_object = ANY($2::uuid[])`, [
      workspaceId,
      old.map((o) => o.object_id),
    ]);
  }
  await c.query(`DELETE FROM object_refs WHERE workspace_id = $1 AND container_id = $2 AND kind = 'board'`, [
    workspaceId,
    boardId,
  ]);
  const els = (scene.elements ?? []) as Parameters<typeof boardElementLabel>[0][];
  for (const el of els) {
    const oid = objectIdOf(el as never);
    if (!oid || (el as { isDeleted?: boolean }).isDeleted) continue;
    const label = boardElementLabel(el, els);
    await c.query(
      `INSERT INTO object_refs (workspace_id, object_id, kind, container_id, label)
       VALUES ($1, $2, 'board', $3, $4)
       ON CONFLICT (workspace_id, object_id) DO UPDATE SET label = EXCLUDED.label, container_id = EXCLUDED.container_id`,
      [workspaceId, oid, boardId, label],
    );
    const to = elementRefId(el);
    if (to && to !== oid) {
      await c.query(
        `INSERT INTO object_links (workspace_id, from_object, to_object) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [workspaceId, oid, to],
      );
    }
  }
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
  opts: { versionKind?: "auto" | "manual" } = {},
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
    if (!role || !can(role, "edit")) {
      await c.query("ROLLBACK");
      throw new Error("forbidden");
    }
    // Metadata-only (name/description) must not 409 when collab bumps scene revision under the client.
    // Scene writes still require an exact base_revision match.
    const metaOnly = fields.scene === undefined;
    if (!metaOnly && baseRevision !== b.revision) {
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
      `UPDATE boards SET scene = $1::jsonb, name = $2, description = $3, revision = $4, search_text = $5, updated_at = now() WHERE id = $6`,
      [JSON.stringify(scene), name, description, next, boardSearchText(name, scene), id],
    );

    if (fields.scene !== undefined) {
      const { rows: last } = await c.query<{ created_at: Date }>(
        `SELECT created_at FROM board_versions WHERE board_id = $1 ORDER BY created_at DESC LIMIT 1`,
        [id],
      );
      // Auto snapshots are throttled to one per 5 min; restores (versionKind) always record a row.
      const needSnap =
        !!opts.versionKind || !last[0] || Date.now() - new Date(last[0].created_at).getTime() >= 300_000;
      if (needSnap) {
        await c.query(
          `INSERT INTO board_versions (id, board_id, revision, scene, editor, kind)
           VALUES ($1, $2, $3, $4::jsonb, $5, $6)`,
          [uuid(), id, next, JSON.stringify(scene), user.id, opts.versionKind ?? "auto"],
        );
      }

      await syncBoardRefs(c, b.workspace_id, id, scene);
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
