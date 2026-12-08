import JSZip from "jszip";
import { safeFilename } from "../doc-export";
import { query } from "../db";
import { can } from "../permissions";
import type { SessionUser } from "../session";
import { membershipRole } from "./workspaces";

/**
 * Whole-workspace backup: manifest.json + boards/*.json + docs/*.json.
 * Owner/admin only (manage_members), matching who can see every member and package anyway.
 */
export async function exportWorkspaceZip(
  user: SessionUser,
  workspaceId: string,
): Promise<{ buffer: Buffer; name: string } | { error: "not_found" | "forbidden" }> {
  const role = await membershipRole(workspaceId, user.id);
  if (!role) return { error: "not_found" };
  if (!can(role, "manage_members")) return { error: "forbidden" };

  const { rows: ws } = await query<{ name: string }>(`SELECT name FROM workspaces WHERE id = $1`, [workspaceId]);
  if (!ws[0]) return { error: "not_found" };

  const { rows: boards } = await query<{
    id: string;
    name: string;
    description: string;
    revision: number;
    scene: unknown;
    updated_at: Date;
  }>(`SELECT id, name, description, revision, scene, updated_at FROM boards WHERE workspace_id = $1 ORDER BY name`, [
    workspaceId,
  ]);
  const { rows: docs } = await query<{
    id: string;
    title: string;
    revision: number;
    content: unknown;
    updated_at: Date;
  }>(`SELECT id, title, revision, content, updated_at FROM docs WHERE workspace_id = $1 ORDER BY title`, [
    workspaceId,
  ]);

  const zip = new JSZip();
  const manifest = {
    schema_version: 1,
    exported_at: new Date().toISOString(),
    workspace: { id: workspaceId, name: ws[0].name },
    boards: [] as { id: string; name: string; revision: number; file: string }[],
    docs: [] as { id: string; title: string; revision: number; file: string }[],
  };

  for (const b of boards) {
    const file = `boards/${safeFilename(b.name, "board")}-${b.id.slice(0, 8)}.json`;
    manifest.boards.push({ id: b.id, name: b.name, revision: b.revision, file });
    zip.file(
      file,
      JSON.stringify(
        {
          id: b.id,
          name: b.name,
          description: b.description,
          revision: b.revision,
          updated_at: new Date(b.updated_at).toISOString(),
          scene: b.scene,
        },
        null,
        2,
      ),
    );
  }
  for (const d of docs) {
    const file = `docs/${safeFilename(d.title, "doc")}-${d.id.slice(0, 8)}.json`;
    manifest.docs.push({ id: d.id, title: d.title, revision: d.revision, file });
    zip.file(
      file,
      JSON.stringify(
        {
          id: d.id,
          title: d.title,
          revision: d.revision,
          updated_at: new Date(d.updated_at).toISOString(),
          content: d.content,
        },
        null,
        2,
      ),
    );
  }
  zip.file("manifest.json", JSON.stringify(manifest, null, 2));

  const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
  return { buffer, name: `${safeFilename(ws[0].name, "workspace")}-export.zip` };
}
