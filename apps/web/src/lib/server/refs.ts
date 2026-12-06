import { boardElementLabel } from "../board-element-label";
import { query } from "../db";
import { objectIdOf } from "../object-ids";
import { hrefFor, type Resolved, type Target } from "../references";
import type { SessionUser } from "../session";
import { membershipRole } from "./workspaces";
import { getBoard, listBoards } from "./boards";
import { getDoc, listDocs } from "./docs";

type Node = { type?: string; text?: string; attrs?: { object_id?: string | null }; content?: Node[] };
const textOf = (n: Node): string => (n.text ?? "") + (n.content ?? []).map(textOf).join("");
const BLOCKS = new Set(["paragraph", "heading", "codeBlock", "blockquote", "taskItem", "listItem", "image"]);

export async function listTargets(user: SessionUser, workspaceId: string): Promise<Target[]> {
  if (!(await membershipRole(workspaceId, user.id))) return [];

  const { rows } = await query<{
    object_id: string;
    kind: "board" | "doc";
    container_id: string;
    label: string | null;
    container_name: string;
  }>(
    `SELECT r.object_id, r.kind, r.container_id, r.label,
       COALESCE(b.name, d.title, '') AS container_name
     FROM object_refs r
     LEFT JOIN boards b ON b.id = r.container_id AND r.kind = 'board'
     LEFT JOIN docs d ON d.id = r.container_id AND r.kind = 'doc'
     WHERE r.workspace_id = $1`,
    [workspaceId],
  );

  if (rows.length) {
    // Prefer live board-scene labels over stale object_refs (e.g. raw "rectangle").
    const liveBoardLabels = new Map<string, string>();
    const boardIds = [...new Set(rows.filter((r) => r.kind === "board").map((r) => r.container_id))];
    for (const boardId of boardIds) {
      const full = await getBoard(user, boardId);
      const els = (full?.scene.elements ?? []) as Parameters<typeof boardElementLabel>[0][];
      for (const el of els) {
        const oid = objectIdOf(el as never);
        if (!oid || (el as { isDeleted?: boolean }).isDeleted) continue;
        liveBoardLabels.set(oid, boardElementLabel(el, els));
      }
    }
    return rows.map((r) => ({
      ref: { type: r.kind, object_id: r.object_id },
      label: (r.kind === "board" ? liveBoardLabels.get(r.object_id) : undefined) || r.label || r.object_id,
      container: r.container_name,
      href: hrefFor(workspaceId, r.kind, r.container_id, r.object_id),
    }));
  }

  const out: Target[] = [];
  for (const b of await listBoards(user, workspaceId)) {
    const full = await getBoard(user, b.id);
    const els = (full?.scene.elements ?? []) as Parameters<typeof boardElementLabel>[0][];
    for (const el of els) {
      const id = objectIdOf(el as never);
      if (!id || (el as { isDeleted?: boolean }).isDeleted) continue;
      out.push({
        ref: { type: "board", object_id: id },
        label: boardElementLabel(el, els),
        container: b.name,
        href: hrefFor(workspaceId, "board", b.id, id),
      });
    }
  }
  for (const d of await listDocs(user, workspaceId)) {
    const full = await getDoc(user, d.id);
    const walk = (n: Node) => {
      const id = n.attrs?.object_id;
      if (n.type && BLOCKS.has(n.type) && id) {
        const label = (n.type === "image" ? "image" : textOf(n)).trim().slice(0, 60);
        if (label)
          out.push({
            ref: { type: "doc", object_id: id },
            label,
            container: d.title,
            href: hrefFor(workspaceId, "doc", d.id, id),
          });
      }
      (n.content ?? []).forEach(walk);
    };
    if (full) walk(full.content as Node);
  }
  return out;
}

export async function resolveRefs(
  user: SessionUser,
  workspaceId: string,
  ids: string[],
): Promise<Record<string, Resolved>> {
  const all = await listTargets(user, workspaceId);
  const byId = new Map(all.map((t) => [t.ref.object_id, t]));
  return Object.fromEntries(
    ids.map((id) => [id, byId.has(id) ? { status: "ok" as const, target: byId.get(id)! } : { status: "broken" as const }]),
  );
}
