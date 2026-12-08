import { query } from "../db";
import { uuid } from "../ids";
import type { SessionUser } from "../session";

export type NotificationKind =
  | "invited"
  | "joined"
  | "comment"
  | "mention"
  | "package_ready"
  | "package_sent"
  | "package_result";

export type NotificationRow = {
  id: string;
  workspace_id: string | null;
  kind: NotificationKind | string;
  payload: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
};

function iso(d: Date | string | null): string | null {
  if (!d) return null;
  return typeof d === "string" ? d : d.toISOString();
}

export async function createNotification(input: {
  userId: string;
  workspaceId?: string | null;
  kind: NotificationKind | string;
  payload?: Record<string, unknown>;
}): Promise<string> {
  const id = uuid();
  await query(
    `INSERT INTO notifications (id, user_id, workspace_id, kind, payload)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [id, input.userId, input.workspaceId ?? null, input.kind, JSON.stringify(input.payload ?? {})],
  );
  return id;
}

export async function listNotifications(
  user: SessionUser,
  opts?: { limit?: number },
): Promise<{ items: NotificationRow[]; unread: number }> {
  const limit = Math.min(Math.max(opts?.limit ?? 30, 1), 100);
  const { rows } = await query<{
    id: string;
    workspace_id: string | null;
    kind: string;
    payload: Record<string, unknown>;
    read_at: Date | null;
    created_at: Date;
  }>(
    `SELECT id, workspace_id, kind, payload, read_at, created_at
     FROM notifications WHERE user_id = $1
     ORDER BY created_at DESC LIMIT $2`,
    [user.id, limit],
  );
  const { rows: unreadRows } = await query<{ n: string }>(
    `SELECT count(*)::text AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL`,
    [user.id],
  );
  return {
    items: rows.map((r) => ({
      id: r.id,
      workspace_id: r.workspace_id,
      kind: r.kind,
      payload: r.payload ?? {},
      read_at: iso(r.read_at),
      created_at: iso(r.created_at)!,
    })),
    unread: Number(unreadRows[0]?.n ?? 0),
  };
}

export async function markNotificationsRead(
  user: SessionUser,
  opts: { ids?: string[]; all?: boolean },
): Promise<{ updated: number }> {
  if (opts.all) {
    const { rowCount } = await query(
      `UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL`,
      [user.id],
    );
    return { updated: rowCount ?? 0 };
  }
  const ids = (opts.ids ?? []).filter(Boolean);
  if (!ids.length) return { updated: 0 };
  const { rowCount } = await query(
    `UPDATE notifications SET read_at = now()
     WHERE user_id = $1 AND read_at IS NULL AND id = ANY($2::uuid[])`,
    [user.id, ids],
  );
  return { updated: rowCount ?? 0 };
}
