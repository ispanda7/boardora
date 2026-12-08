import { boardThumbnailSvg, docSnippetLines } from "../board-thumbnail";
import { query } from "../db";
import { checklistProgress, deriveAttention, derivePipeline } from "../home-derive";
import type { SessionUser } from "../session";
import { can } from "../permissions";
import { resolvePackageLabel, type PackageItem } from "./packages";
import { membershipRole } from "./workspaces";
import { listStars } from "./stars";
import { escapeLike, highlightSnippet } from "../search-text";

function textFromDoc(content: unknown): string {
  type Node = { type?: string; text?: string; content?: Node[] };
  const walk = (n: Node): string => (n.text ?? "") + (n.content ?? []).map(walk).join(" ");
  return walk((content as Node) ?? {}).replace(/\s+/g, " ").trim();
}

export async function getWorkspaceHome(user: SessionUser, workspaceId: string) {
  const role = await membershipRole(workspaceId, user.id);
  if (!role) return null;

  const { rows: wsRows } = await query<{ name: string }>(`SELECT name FROM workspaces WHERE id = $1`, [workspaceId]);
  if (!wsRows[0]) return null;
  const name = wsRows[0].name;

  const { rows: boards } = await query<{
    id: string;
    name: string;
    scene: { elements?: unknown[] };
    updated_at: Date;
    revision: number;
  }>(
    `SELECT id, name, scene, updated_at, revision FROM boards WHERE workspace_id = $1 ORDER BY updated_at DESC`,
    [workspaceId],
  );
  const { rows: docs } = await query<{
    id: string;
    title: string;
    content: unknown;
    updated_at: Date;
    revision: number;
  }>(
    `SELECT id, title, content, updated_at, revision FROM docs WHERE workspace_id = $1 ORDER BY updated_at DESC`,
    [workspaceId],
  );

  const { rows: pkgs } = await query<{
    id: string;
    content_hash: string;
    created_at: Date;
    manifest: { items?: unknown[]; name?: string };
  }>(
    `SELECT id, content_hash, created_at, manifest FROM context_packages
     WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT 5`,
    [workspaceId],
  );
  const latestPkg = pkgs[0] ?? null;
  let latestRun: { id: string; status: string; finished_at: Date | null; package_id: string } | null = null;
  if (latestPkg) {
    const { rows: runs } = await query<{ id: string; status: string; finished_at: Date | null; package_id: string }>(
      `SELECT id, status, finished_at, package_id FROM runs WHERE package_id = $1 ORDER BY started_at DESC NULLS LAST LIMIT 1`,
      [latestPkg.id],
    );
    latestRun = runs[0] ?? null;
  }

  const { rows: comments } = await query<{
    id: string;
    doc_id: string;
    body: string;
    created_at: Date;
    author_id: string;
    author_email: string;
    doc_title: string;
  }>(
    `SELECT c.id, c.doc_id, c.body, c.created_at, c.author_id, u.email AS author_email, d.title AS doc_title
     FROM doc_comments c
     JOIN docs d ON d.id = c.doc_id
     JOIN users u ON u.id = c.author_id
     WHERE c.workspace_id = $1 AND c.resolved_at IS NULL
     ORDER BY c.created_at DESC LIMIT 20`,
    [workspaceId],
  );

  const { rows: pendingInvites } = await query<{ email: string; expires_at: Date }>(
    `SELECT email, expires_at FROM invites WHERE workspace_id = $1 AND accepted_at IS NULL AND expires_at > now()`,
    [workspaceId],
  );

  const { rows: members } = await query<{ email: string; role: string; user_id: string }>(
    `SELECT u.email, m.role, u.id AS user_id
     FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.workspace_id = $1 AND m.joined_at IS NOT NULL
     ORDER BY CASE m.role WHEN 'owner' THEN 0 ELSE 1 END, u.email`,
    [workspaceId],
  );

  const { rows: linkCount } = await query<{ n: string }>(
    `SELECT count(*)::text AS n FROM object_links WHERE workspace_id = $1`,
    [workspaceId],
  );

  const stars = await listStars(user, workspaceId);
  const starSet = new Set(stars.map((s) => `${s.object_type}:${s.object_id}`));

  const { rows: boardLinkCounts } = await query<{ container_id: string; n: string }>(
    `SELECT r.container_id, count(*)::text AS n
     FROM object_refs r
     JOIN object_links l ON l.workspace_id = r.workspace_id AND (l.from_object = r.object_id OR l.to_object = r.object_id)
     WHERE r.workspace_id = $1 AND r.kind = 'board'
     GROUP BY r.container_id`,
    [workspaceId],
  );
  const boardLinks = new Map(boardLinkCounts.map((r) => [r.container_id, Number(r.n)]));

  // Fallback: count refs with ref_type doc on board elements via object_refs labels
  const { rows: reqCounts } = await query<{ container_id: string; n: string }>(
    `SELECT container_id, count(*)::text AS n FROM object_refs
     WHERE workspace_id = $1 AND kind = 'board' AND label IS NOT NULL
     GROUP BY container_id`,
    [workspaceId],
  );
  for (const r of reqCounts) {
    if (!boardLinks.has(r.container_id)) boardLinks.set(r.container_id, Number(r.n));
  }

  const recent = [
    ...boards.map((b) => ({
      type: "board" as const,
      id: b.id,
      title: b.name,
      updated_at: b.updated_at.toISOString(),
      starred: starSet.has(`board:${b.id}`),
      linked_requirements: boardLinks.get(b.id) ?? 0,
      thumbnail_svg: boardThumbnailSvg((b.scene?.elements ?? []) as never),
      snippet: [] as string[],
      href: `/workspaces/${workspaceId}/boards/${b.id}`,
    })),
    ...docs.map((d) => ({
      type: "doc" as const,
      id: d.id,
      title: d.title,
      updated_at: d.updated_at.toISOString(),
      starred: starSet.has(`doc:${d.id}`),
      linked_requirements: 0,
      thumbnail_svg: "",
      snippet: docSnippetLines(textFromDoc(d.content)),
      href: `/workspaces/${workspaceId}/docs/${d.id}`,
    })),
  ]
    .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))
    .slice(0, 8);

  const latestPkgLabel = latestPkg
    ? await resolvePackageLabel({
        name: latestPkg.manifest?.name,
        items: latestPkg.manifest?.items as PackageItem[] | undefined,
      })
    : null;

  const packagesAwaiting =
    can(role, "send") && latestPkg && latestPkgLabel && (!latestRun || latestRun.status === "queued")
      ? [
          {
            id: latestPkg.id,
            label: latestPkgLabel,
            created_at: latestPkg.created_at.toISOString(),
          },
        ]
      : latestPkg && !latestRun && latestPkgLabel
        ? [
            {
              id: latestPkg.id,
              label: latestPkgLabel,
              created_at: latestPkg.created_at.toISOString(),
            },
          ]
        : [];

  // If a package exists but no run, treat as awaiting confirm for senders
  const attention = deriveAttention({
    role,
    packagesAwaiting: can(role, "send") && latestPkg && !latestRun && latestPkgLabel
      ? [
          {
            id: latestPkg.id,
            label: latestPkgLabel,
            created_at: latestPkg.created_at.toISOString(),
          },
        ]
      : packagesAwaiting,
    unresolvedComments: comments.map((c) => ({
      id: c.id,
      doc_id: c.doc_id,
      doc_title: c.doc_title,
      body: c.body,
      created_at: c.created_at.toISOString(),
      author_id: c.author_id,
    })),
    pendingInvites: pendingInvites.map((p) => ({
      email: p.email,
      expires_at: p.expires_at.toISOString(),
    })),
    userId: user.id,
    workspaceId,
  });

  const pipeline = derivePipeline({
    hasBoard: boards.length > 0,
    hasDoc: docs.length > 0,
    latestPackage: latestPkg
      ? {
          id: latestPkg.id,
          content_hash: latestPkg.content_hash,
          created_at: latestPkg.created_at.toISOString(),
          item_count: Array.isArray(latestPkg.manifest?.items) ? latestPkg.manifest.items!.length : 0,
          label: latestPkgLabel ?? undefined,
        }
      : null,
    latestRun: latestRun
      ? { status: latestRun.status, finished_at: latestRun.finished_at?.toISOString() ?? null }
      : null,
  });

  const shortName = (email: string) => {
    const local = email.split("@")[0] ?? email;
    const parts = local.split(/[._-]+/).filter(Boolean);
    if (!parts.length) return email;
    return parts.map((p) => p[0]!.toUpperCase() + p.slice(1)).join(" ");
  };

  type Act = {
    id: string;
    at: string;
    kind: string;
    title: string;
    href?: string;
    actor?: string;
    role?: string;
    self?: boolean;
  };
  const activity: Act[] = [];
  for (const b of boards.slice(0, 10)) {
    activity.push({
      id: `board:${b.id}:${b.revision}`,
      at: b.updated_at.toISOString(),
      kind: "board_updated",
      title: b.name,
      href: `/workspaces/${workspaceId}/boards/${b.id}`,
    });
  }
  for (const d of docs.slice(0, 10)) {
    activity.push({
      id: `doc:${d.id}:${d.revision}`,
      at: d.updated_at.toISOString(),
      kind: "doc_updated",
      title: d.title,
      href: `/workspaces/${workspaceId}/docs/${d.id}`,
    });
  }
  for (const c of comments.slice(0, 10)) {
    activity.push({
      id: `cmt:${c.id}`,
      at: c.created_at.toISOString(),
      kind: "comment",
      title: c.doc_title,
      actor: shortName(c.author_email),
      self: c.author_id === user.id,
      href: `/workspaces/${workspaceId}/docs/${c.doc_id}`,
    });
  }
  for (const p of pkgs) {
    const title = await resolvePackageLabel({
      name: (p.manifest as { name?: string })?.name,
      items: (p.manifest as { items?: PackageItem[] })?.items,
    });
    activity.push({
      id: `pkg:${p.id}`,
      at: p.created_at.toISOString(),
      kind: "package",
      title,
      href: `/workspaces/${workspaceId}/packages/${p.id}`,
    });
  }
  // Recent joins
  const { rows: joins } = await query<{ email: string; role: string; joined_at: Date; user_id: string }>(
    `SELECT u.email, m.role, m.joined_at, u.id AS user_id
     FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.workspace_id = $1 AND m.joined_at IS NOT NULL
     ORDER BY m.joined_at DESC LIMIT 10`,
    [workspaceId],
  );
  for (const j of joins) {
    activity.push({
      id: `join:${j.user_id}:${j.joined_at.toISOString()}`,
      at: j.joined_at.toISOString(),
      kind: "joined",
      title: shortName(j.email),
      actor: shortName(j.email),
      role: j.role,
      self: j.user_id === user.id,
      href: `/workspaces/${workspaceId}/settings/members`,
    });
  }
  activity.sort((a, b) => (a.at < b.at ? 1 : -1));

  const checklist = checklistProgress({
    boardCreated: boards.length > 0,
    requirementLinked: Number(linkCount[0]?.n ?? 0) > 0 || boardLinks.size > 0,
    packageReviewed: !!latestPkg,
    sent: !!latestRun,
  });

  const counts = {
    boards: boards.length,
    docs: docs.length,
    attention: attention.length,
  };

  return {
    workspace: { id: workspaceId, name, my_role: role },
    greeting_name: name,
    counts,
    pipeline,
    attention,
    recent,
    starred: stars,
    activity: activity.slice(0, 30),
    team: members.map((m) => ({ email: m.email, role: m.role, user_id: m.user_id })),
    checklist,
    can: {
      edit: can(role, "edit"),
      send: can(role, "send"),
      manage_members: can(role, "manage_members"),
    },
  };
}

export async function searchWorkspace(user: SessionUser, workspaceId: string, q: string) {
  const role = await membershipRole(workspaceId, user.id);
  if (!role) return null;
  const term = q.trim().toLowerCase().slice(0, 100);
  if (!term)
    return {
      results: [] as Array<{ type: string; id: string; title: string; href: string; subtitle?: string; highlight?: string }>,
    };
  const like = `%${escapeLike(term)}%`;

  // Name/title substring OR body substring (search_text, trigram-indexed when pg_trgm exists) OR
  // all-words match via the 'simple' tsvector GIN index. Name matches rank first.
  const { rows: boards } = await query<{ id: string; name: string; search_text: string | null }>(
    `SELECT id, name, search_text FROM boards
     WHERE workspace_id = $1 AND (
       name ILIKE $2 OR search_text ILIKE $2
       OR to_tsvector('simple', coalesce(search_text, '')) @@ plainto_tsquery('simple', $3)
     )
     ORDER BY (name ILIKE $2) DESC, updated_at DESC LIMIT 10`,
    [workspaceId, like, term],
  );
  const { rows: docs } = await query<{ id: string; title: string; search_text: string | null }>(
    `SELECT id, title, search_text FROM docs
     WHERE workspace_id = $1 AND (
       title ILIKE $2 OR search_text ILIKE $2
       OR to_tsvector('simple', coalesce(search_text, '')) @@ plainto_tsquery('simple', $3)
     )
     ORDER BY (title ILIKE $2) DESC, updated_at DESC LIMIT 10`,
    [workspaceId, like, term],
  );
  const { rows: members } = await query<{ email: string; role: string }>(
    `SELECT u.email, m.role FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.workspace_id = $1 AND m.joined_at IS NOT NULL AND lower(u.email) LIKE $2 LIMIT 10`,
    [workspaceId, `%${term}%`],
  );

  /** Body snippet, only when the match is not simply the title. */
  const highlightFor = (title: string, searchText: string | null): string | undefined => {
    if (title.toLowerCase().includes(term)) return undefined;
    return highlightSnippet(searchText, term) ?? undefined;
  };
  const withHighlight = <T extends object>(base: T, label: string, h: string | undefined) =>
    h ? { ...base, subtitle: `${label} · ${h}`, highlight: h } : { ...base, subtitle: label };
  const results = [
    ...boards.map((b) =>
      withHighlight(
        { type: "board", id: b.id, title: b.name, href: `/workspaces/${workspaceId}/boards/${b.id}` },
        "Board",
        highlightFor(b.name, b.search_text),
      ),
    ),
    ...docs.map((d) =>
      withHighlight(
        { type: "doc", id: d.id, title: d.title, href: `/workspaces/${workspaceId}/docs/${d.id}` },
        "Doc",
        highlightFor(d.title, d.search_text),
      ),
    ),
    ...members.map((m) => ({
      type: "member",
      id: m.email,
      title: m.email,
      href: `/workspaces/${workspaceId}/settings/members`,
      subtitle: m.role,
    })),
  ];

  // Action shortcuts
  const actions = [
    { type: "action", id: "new-board", title: "New board", href: `/workspaces/${workspaceId}/boards`, subtitle: "Action" },
    { type: "action", id: "new-doc", title: "New doc", href: `/workspaces/${workspaceId}/docs`, subtitle: "Action" },
    { type: "action", id: "review", title: "Review & send", href: `/workspaces/${workspaceId}/packages/new`, subtitle: "Action" },
    { type: "action", id: "invite", title: "Invite people", href: `/workspaces/${workspaceId}/settings/members`, subtitle: "Action" },
  ].filter((a) => a.title.toLowerCase().includes(term) || term.length < 2);

  return { results: [...actions.filter((a) => term.length < 2 || a.title.toLowerCase().includes(term)), ...results].slice(0, 20) };
}
