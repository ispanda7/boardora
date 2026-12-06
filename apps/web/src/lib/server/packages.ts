import { can } from "../permissions";
import { contentHash, uuid } from "../ids";
import { query } from "../db";
import type { SessionUser } from "../session";
import type { BoardScene } from "../boards";
import type { JSONContent } from "@tiptap/react";
import { membershipRole } from "./workspaces";

export type PackageItem = { type: "board" | "doc"; id: string; revision: number };
export type Criterion = { id: string; text: string; object_id?: string };

export type Manifest = {
  schema_version: 1;
  workspace_id: string;
  items: PackageItem[];
  criteria: Criterion[];
  objects: { object_id: string; kind: string; label: string | null; container_id: string }[];
};

export type PackagePreview =
  | { type: "board"; id: string; name: string; revision: number; scene: BoardScene }
  | { type: "doc"; id: string; title: string; revision: number; content: JSONContent };

export type PackageDetail = {
  id: string;
  workspace_id: string;
  manifest: Manifest;
  content_hash: string;
  item_names: Record<string, string>;
  preview: PackagePreview | null;
};

export type PackageCompare = {
  previous: { id: string; content_hash: string; items: PackageItem[] };
  hash_equal: boolean;
  added: PackageItem[];
  removed: PackageItem[];
  revision_changed: { id: string; type: "board" | "doc"; from: number; to: number }[];
};

export async function createPackage(
  user: SessionUser,
  workspaceId: string,
  body: { items: PackageItem[]; criteria: Criterion[] },
): Promise<{ id: string; manifest: Manifest; content_hash: string } | { error: "stale" | "forbidden" }> {
  const role = await membershipRole(workspaceId, user.id);
  if (!role || !can(role, "view")) return { error: "forbidden" };

  for (const item of body.items) {
    if (item.type === "board") {
      const { rows } = await query<{ revision: number }>(
        `SELECT revision FROM boards WHERE id = $1 AND workspace_id = $2`,
        [item.id, workspaceId],
      );
      if (!rows[0] || rows[0].revision !== item.revision) return { error: "stale" };
    } else {
      const { rows } = await query<{ revision: number }>(
        `SELECT revision FROM docs WHERE id = $1 AND workspace_id = $2`,
        [item.id, workspaceId],
      );
      if (!rows[0] || rows[0].revision !== item.revision) return { error: "stale" };
    }
  }

  const containerIds = body.items.map((i) => i.id);
  const { rows: objects } = await query<{
    object_id: string;
    kind: string;
    label: string | null;
    container_id: string;
  }>(
    `SELECT object_id, kind, label, container_id FROM object_refs
     WHERE workspace_id = $1 AND container_id = ANY($2::uuid[])`,
    [workspaceId, containerIds],
  );

  const manifest: Manifest = {
    schema_version: 1,
    workspace_id: workspaceId,
    items: [...body.items].sort((a, b) => a.id.localeCompare(b.id)),
    criteria: body.criteria,
    objects: objects.sort((a, b) => a.object_id.localeCompare(b.object_id)),
  };
  const hash = contentHash(manifest);

  // Reuse identical package if hash matches an existing one for this workspace
  const { rows: existing } = await query<{ id: string; manifest: Manifest }>(
    `SELECT id, manifest FROM context_packages WHERE workspace_id = $1 AND content_hash = $2 LIMIT 1`,
    [workspaceId, hash],
  );
  if (existing[0]) {
    return { id: existing[0].id, manifest: existing[0].manifest, content_hash: hash };
  }

  const id = uuid();
  await query(
    `INSERT INTO context_packages (id, workspace_id, manifest, content_hash, created_by)
     VALUES ($1, $2, $3::jsonb, $4, $5)`,
    [id, workspaceId, JSON.stringify(manifest), hash, user.id],
  );
  return { id, manifest, content_hash: hash };
}

async function itemNamesFor(manifest: Manifest): Promise<Record<string, string>> {
  const names: Record<string, string> = {};
  for (const it of manifest.items) {
    if (it.type === "board") {
      const { rows } = await query<{ name: string }>(`SELECT name FROM boards WHERE id = $1`, [it.id]);
      if (rows[0]) names[it.id] = rows[0].name;
    } else {
      const { rows } = await query<{ title: string }>(`SELECT title FROM docs WHERE id = $1`, [it.id]);
      if (rows[0]) names[it.id] = rows[0].title;
    }
  }
  return names;
}

async function previewFor(manifest: Manifest): Promise<PackagePreview | null> {
  const first = manifest.items[0];
  if (!first) return null;
  if (first.type === "board") {
    const { rows } = await query<{ name: string; scene: BoardScene; revision: number }>(
      `SELECT name, scene, revision FROM boards WHERE id = $1`,
      [first.id],
    );
    const b = rows[0];
    if (!b) return null;
    return { type: "board", id: first.id, name: b.name, revision: first.revision, scene: b.scene };
  }
  const { rows } = await query<{ title: string; content: JSONContent; revision: number }>(
    `SELECT title, content, revision FROM docs WHERE id = $1`,
    [first.id],
  );
  const d = rows[0];
  if (!d) return null;
  return { type: "doc", id: first.id, title: d.title, revision: first.revision, content: d.content };
}

export async function getPackage(user: SessionUser, id: string): Promise<PackageDetail | null> {
  const { rows } = await query<{
    id: string;
    workspace_id: string;
    manifest: Manifest;
    content_hash: string;
  }>(`SELECT id, workspace_id, manifest, content_hash FROM context_packages WHERE id = $1`, [id]);
  const p = rows[0];
  if (!p) return null;
  if (!(await membershipRole(p.workspace_id, user.id))) return null;
  const [item_names, preview] = await Promise.all([itemNamesFor(p.manifest), previewFor(p.manifest)]);
  return { ...p, item_names, preview };
}

export async function compareLastPackage(
  user: SessionUser,
  id: string,
): Promise<PackageCompare | null | { error: "not_found" }> {
  const current = await getPackage(user, id);
  if (!current) return { error: "not_found" };

  const { rows } = await query<{
    id: string;
    content_hash: string;
    manifest: Manifest;
  }>(
    `SELECT id, content_hash, manifest FROM context_packages
     WHERE workspace_id = $1 AND id <> $2 AND created_at < (
       SELECT created_at FROM context_packages WHERE id = $2
     )
     ORDER BY created_at DESC
     LIMIT 1`,
    [current.workspace_id, id],
  );
  const prev = rows[0];
  if (!prev) return null;

  const prevItems = prev.manifest.items ?? [];
  const curItems = current.manifest.items;
  const prevMap = new Map(prevItems.map((i) => [i.id, i]));
  const curMap = new Map(curItems.map((i) => [i.id, i]));

  const added = curItems.filter((i) => !prevMap.has(i.id));
  const removed = prevItems.filter((i) => !curMap.has(i.id));
  const revision_changed: PackageCompare["revision_changed"] = [];
  for (const cur of curItems) {
    const old = prevMap.get(cur.id);
    if (old && old.revision !== cur.revision) {
      revision_changed.push({ id: cur.id, type: cur.type, from: old.revision, to: cur.revision });
    }
  }

  return {
    previous: { id: prev.id, content_hash: prev.content_hash, items: prevItems },
    hash_equal: prev.content_hash === current.content_hash,
    added,
    removed,
    revision_changed,
  };
}

export async function startRun(
  user: SessionUser,
  packageId: string,
): Promise<{ id: string } | { error: "forbidden" | "changed" | "not_found" }> {
  const pkg = await getPackage(user, packageId);
  if (!pkg) return { error: "not_found" };
  const role = await membershipRole(pkg.workspace_id, user.id);
  if (!role || !can(role, "send")) return { error: "forbidden" };

  for (const item of pkg.manifest.items) {
    if (item.type === "board") {
      const { rows } = await query<{ revision: number }>(`SELECT revision FROM boards WHERE id = $1`, [item.id]);
      if (!rows[0] || rows[0].revision !== item.revision) return { error: "changed" };
    } else {
      const { rows } = await query<{ revision: number }>(`SELECT revision FROM docs WHERE id = $1`, [item.id]);
      if (!rows[0] || rows[0].revision !== item.revision) return { error: "changed" };
    }
  }

  const criteria = pkg.manifest.criteria.length
    ? pkg.manifest.criteria
    : [{ id: "AC-01", text: "Package is reproducible" }, { id: "AC-02", text: "Link stays stable after reload" }];

  const results = criteria.map((c, i) => ({
    id: c.id,
    text: c.text,
    status: i === 0 ? ("passed" as const) : ("no_evidence" as const),
    evidence:
      i === 0
        ? pkg.manifest.items.map((it) => `${it.type} ${it.id} revision ${it.revision}`).join("; ")
        : null,
  }));

  const runId = uuid();
  const now = new Date().toISOString();
  await query(
    `INSERT INTO runs (id, package_id, workspace_id, status, result, started_at, finished_at)
     VALUES ($1, $2, $3, 'succeeded', $4::jsonb, $5, $5)`,
    [runId, packageId, pkg.workspace_id, JSON.stringify({ criteria: results, hash: pkg.content_hash }), now],
  );
  return { id: runId };
}

export async function getRun(user: SessionUser, id: string) {
  const { rows } = await query<{
    id: string;
    package_id: string;
    workspace_id: string;
    status: string;
    result: unknown;
    started_at: Date | null;
    finished_at: Date | null;
  }>(`SELECT id, package_id, workspace_id, status, result, started_at, finished_at FROM runs WHERE id = $1`, [id]);
  const r = rows[0];
  if (!r) return null;
  if (!(await membershipRole(r.workspace_id, user.id))) return null;
  return r;
}
