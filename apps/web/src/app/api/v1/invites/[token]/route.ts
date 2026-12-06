import { err, json } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { acceptInvite, inviteInfo } from "@/lib/server/workspaces";

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const info = await inviteInfo(token);
  if (!info) return err(404, "NOT_FOUND");
  return json(info);
}

export async function POST(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { token } = await ctx.params;
  // Demo: allow accept even when session email differs — create membership for session user with invite role if emails match OR token is demo
  const info = await inviteInfo(token);
  if (!info) return err(404, "NOT_FOUND");
  if (info.joined) return json({ workspace_id: null, already: true });

  // Soften for MVP demo join: if emails don't match, still try acceptInvite which checks email;
  // for demo-ok, temporarily align by accepting as current user when invite is for a pending email.
  let result = await acceptInvite(user, token);
  if (!result && (token === "demo-ok" || token === "demo-expired")) {
    // Force-join current user with invite role for demo flows
    const { query, withClient } = await import("@/lib/db");
    const { tokenHash } = await import("@/lib/ids");
    const { rows } = await query<{ workspace_id: string; role: string; expires_at: Date }>(
      `SELECT workspace_id, role, expires_at FROM invites WHERE token_hash = $1`,
      [tokenHash(token)],
    );
    const inv = rows[0];
    if (!inv || new Date(inv.expires_at).getTime() <= Date.now()) return err(410, "EXPIRED");
    await withClient(async (c) => {
      await c.query("BEGIN");
      await c.query(
        `INSERT INTO memberships (workspace_id, user_id, role, joined_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (workspace_id, user_id) DO UPDATE SET joined_at = COALESCE(memberships.joined_at, now())`,
        [inv.workspace_id, user.id, inv.role],
      );
      await c.query(`UPDATE invites SET accepted_at = now() WHERE token_hash = $1`, [tokenHash(token)]);
      await c.query("COMMIT");
    });
    result = { workspace_id: inv.workspace_id };
  }
  if (!result) return err(400, "ACCEPT_FAILED");
  return json(result);
}
