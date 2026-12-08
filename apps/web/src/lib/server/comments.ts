import type { DocComment } from "../docs";
import { query } from "../db";
import { uuid } from "../ids";
import { can } from "../permissions";
import type { MemberRole } from "../workspace";
import type { SessionUser } from "../session";
import { appBaseUrl, commentNotifyEmail, getMailer, mentionEmail, type MailLocale } from "./mailer";
import { createNotification } from "./notifications";
import { getUserPrefs } from "./user-prefs";
import { membershipRole } from "./workspaces";

function mapComment(r: {
  id: string;
  doc_id: string;
  author_id: string;
  author_email: string;
  body: string;
  created_at: Date;
  resolved_at: Date | null;
}): DocComment {
  return {
    id: r.id,
    doc_id: r.doc_id,
    author_id: r.author_id,
    author_email: r.author_email,
    body: r.body,
    created_at: new Date(r.created_at).toISOString(),
    resolved_at: r.resolved_at ? new Date(r.resolved_at).toISOString() : null,
  };
}

async function docWorkspace(docId: string): Promise<{ workspace_id: string } | null> {
  const { rows } = await query<{ workspace_id: string }>(`SELECT workspace_id FROM docs WHERE id = $1`, [docId]);
  return rows[0] ?? null;
}

export async function listComments(user: SessionUser, docId: string): Promise<DocComment[] | null> {
  const doc = await docWorkspace(docId);
  if (!doc) return null;
  if (!(await membershipRole(doc.workspace_id, user.id))) return null;
  const { rows } = await query<{
    id: string;
    doc_id: string;
    author_id: string;
    author_email: string;
    body: string;
    created_at: Date;
    resolved_at: Date | null;
  }>(
    `SELECT c.id, c.doc_id, c.author_id, u.email AS author_email, c.body, c.created_at, c.resolved_at
     FROM doc_comments c JOIN users u ON u.id = c.author_id
     WHERE c.doc_id = $1
     ORDER BY c.created_at ASC`,
    [docId],
  );
  return rows.map(mapComment);
}

export async function createComment(
  user: SessionUser,
  docId: string,
  body: string,
): Promise<DocComment | { error: "not_found" | "forbidden" | "bad_request" }> {
  const text = body.trim();
  if (!text || text.length > 2000) return { error: "bad_request" };
  const doc = await docWorkspace(docId);
  if (!doc) return { error: "not_found" };
  const role = await membershipRole(doc.workspace_id, user.id);
  if (!role || (!can(role, "comment") && !can(role, "edit"))) return { error: "forbidden" };
  const id = uuid();
  await query(
    `INSERT INTO doc_comments (id, workspace_id, doc_id, author_id, body)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, doc.workspace_id, docId, user.id, text],
  );
  const list = await listComments(user, docId);
  const created = list?.find((c) => c.id === id);
  if (!created) return { error: "not_found" };
  await notifyCommentStakeholders(user, doc.workspace_id, docId, text).catch(() => undefined);
  return created;
}

/** Match @name or @email against workspace members. */
function extractMentions(body: string, members: { user_id: string; email: string }[]): string[] {
  const tokens = body.match(/@([^\s@]+(?:@[^\s@]+\.[^\s@]+)?)/g) ?? [];
  const hit = new Set<string>();
  for (const raw of tokens) {
    const t = raw.slice(1).toLowerCase();
    for (const m of members) {
      const email = m.email.toLowerCase();
      const local = email.split("@")[0] ?? "";
      const nameBits = local.split(/[._-]+/);
      if (email === t || local === t || nameBits.some((b) => b === t) || email.startsWith(t)) {
        hit.add(m.user_id);
      }
    }
  }
  return [...hit];
}

async function notifyCommentStakeholders(
  actor: SessionUser,
  workspaceId: string,
  docId: string,
  body: string,
): Promise<void> {
  const { rows: docs } = await query<{ title: string; workspace_id: string }>(
    `SELECT title, workspace_id FROM docs WHERE id = $1`,
    [docId],
  );
  const doc = docs[0];
  if (!doc) return;
  const { rows: ws } = await query<{ name: string }>(`SELECT name FROM workspaces WHERE id = $1`, [workspaceId]);
  const wsName = ws[0]?.name ?? "Workspace";
  const url = `${appBaseUrl()}/workspaces/${workspaceId}/docs/${docId}`;
  const snippet = body.slice(0, 240);

  const { rows: members } = await query<{ user_id: string; email: string; role: MemberRole }>(
    `SELECT m.user_id, u.email, m.role FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.workspace_id = $1 AND m.joined_at IS NOT NULL`,
    [workspaceId],
  );

  const mentioned = new Set(extractMentions(body, members));

  // Doc editors/owners from version history + anyone who edited.
  const { rows: editors } = await query<{ editor: string }>(
    `SELECT DISTINCT editor FROM doc_versions WHERE doc_id = $1`,
    [docId],
  );
  const stakeholders = new Set(editors.map((e) => e.editor));

  for (const m of members) {
    if (m.user_id === actor.id) continue;
    const isMention = mentioned.has(m.user_id);
    const isStakeholder = stakeholders.has(m.user_id);
    if (!isMention && !isStakeholder) continue;

    const kind = isMention ? "mention" : "comment";
    await createNotification({
      userId: m.user_id,
      workspaceId,
      kind,
      payload: {
        workspace_name: wsName,
        actor: actor.email,
        doc_id: docId,
        doc_title: doc.title,
        snippet,
        href: `/workspaces/${workspaceId}/docs/${docId}`,
      },
    });

    const prefs = await getUserPrefs(m.user_id);
    if (isMention && prefs.email_mentions) {
      const loc: MailLocale = prefs.locale;
      const mail = mentionEmail(loc, {
        workspaceName: wsName,
        actor: actor.email,
        docTitle: doc.title,
        snippet,
        url,
      });
      await getMailer().sendMail({ to: m.email, ...mail }).catch(() => undefined);
    } else if (!isMention && isStakeholder) {
      const loc: MailLocale = prefs.locale;
      const mail = commentNotifyEmail(loc, {
        workspaceName: wsName,
        actor: actor.email,
        docTitle: doc.title,
        snippet,
        url,
      });
      // Optional email for comments — only when mention pref is on (shared "activity mail" default).
      if (prefs.email_mentions) {
        await getMailer().sendMail({ to: m.email, ...mail }).catch(() => undefined);
      }
    }
  }
}

export async function resolveComment(
  user: SessionUser,
  docId: string,
  commentId: string,
): Promise<DocComment | { error: "not_found" | "forbidden" }> {
  const doc = await docWorkspace(docId);
  if (!doc) return { error: "not_found" };
  const role = await membershipRole(doc.workspace_id, user.id);
  if (!role) return { error: "forbidden" };

  const { rows } = await query<{ id: string; author_id: string; resolved_at: Date | null }>(
    `SELECT id, author_id, resolved_at FROM doc_comments WHERE id = $1 AND doc_id = $2`,
    [commentId, docId],
  );
  const c = rows[0];
  if (!c) return { error: "not_found" };
  const canResolve = c.author_id === user.id || can(role, "edit") || can(role, "manage_members");
  if (!canResolve) return { error: "forbidden" };
  if (!c.resolved_at) {
    await query(`UPDATE doc_comments SET resolved_at = now() WHERE id = $1`, [commentId]);
  }
  const list = await listComments(user, docId);
  const updated = list?.find((x) => x.id === commentId);
  if (!updated) return { error: "not_found" };
  return updated;
}

/** Author or admin/owner may delete a comment. */
export function canDeleteComment(authorId: string, userId: string, role: string): boolean {
  return authorId === userId || role === "owner" || role === "admin";
}

export async function deleteComment(
  user: SessionUser,
  docId: string,
  commentId: string,
): Promise<{ ok: true } | { error: "not_found" | "forbidden" }> {
  const doc = await docWorkspace(docId);
  if (!doc) return { error: "not_found" };
  const role = await membershipRole(doc.workspace_id, user.id);
  if (!role) return { error: "forbidden" };

  const { rows } = await query<{ id: string; author_id: string }>(
    `SELECT id, author_id FROM doc_comments WHERE id = $1 AND doc_id = $2`,
    [commentId, docId],
  );
  const c = rows[0];
  if (!c) return { error: "not_found" };
  if (!canDeleteComment(c.author_id, user.id, role)) return { error: "forbidden" };
  await query(`DELETE FROM doc_comments WHERE id = $1 AND doc_id = $2`, [commentId, docId]);
  return { ok: true };
}
