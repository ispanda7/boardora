import { query } from "../db";
import type { SessionUser } from "../session";
import { membershipRole } from "./workspaces";

export type StarObjectType = "board" | "doc";
export type Star = { object_type: StarObjectType; object_id: string; created_at: string };

export async function listStars(user: SessionUser, workspaceId: string): Promise<Star[]> {
  if (!(await membershipRole(workspaceId, user.id))) return [];
  const { rows } = await query<{ object_type: StarObjectType; object_id: string; created_at: Date }>(
    `SELECT object_type, object_id, created_at FROM stars
     WHERE user_id = $1 AND workspace_id = $2
     ORDER BY created_at DESC`,
    [user.id, workspaceId],
  );
  return rows.map((r) => ({
    object_type: r.object_type,
    object_id: r.object_id,
    created_at: r.created_at.toISOString(),
  }));
}

export async function addStar(
  user: SessionUser,
  workspaceId: string,
  objectType: StarObjectType,
  objectId: string,
): Promise<{ ok: true } | { error: "forbidden" | "not_found" }> {
  if (!(await membershipRole(workspaceId, user.id))) return { error: "forbidden" };
  const table = objectType === "board" ? "boards" : "docs";
  const { rows } = await query(`SELECT id FROM ${table} WHERE id = $1 AND workspace_id = $2`, [objectId, workspaceId]);
  if (!rows[0]) return { error: "not_found" };
  await query(
    `INSERT INTO stars (user_id, workspace_id, object_type, object_id)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT DO NOTHING`,
    [user.id, workspaceId, objectType, objectId],
  );
  return { ok: true };
}

export async function removeStar(
  user: SessionUser,
  workspaceId: string,
  objectType: StarObjectType,
  objectId: string,
): Promise<{ ok: true } | { error: "forbidden" }> {
  if (!(await membershipRole(workspaceId, user.id))) return { error: "forbidden" };
  await query(
    `DELETE FROM stars WHERE user_id = $1 AND workspace_id = $2 AND object_type = $3 AND object_id = $4`,
    [user.id, workspaceId, objectType, objectId],
  );
  return { ok: true };
}
