import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { createInviteLink, listInviteLinks, revokeInviteLink } from "@/lib/server/workspaces";
import { LINK_INVITE_ROLES, type LinkInviteRole } from "@/lib/workspace";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  return json({ links: await listInviteLinks(user, id) });
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{ role?: LinkInviteRole; max_uses?: number | null }>(req);
  const role = body?.role ?? "viewer";
  if (!(LINK_INVITE_ROLES as readonly string[]).includes(role)) return err(400, "BAD_ROLE");
  const result = await createInviteLink(user, id, role, body?.max_uses);
  if ("error" in result) {
    if (result.error === "forbidden") return err(403, "FORBIDDEN");
    return err(400, "BAD_ROLE");
  }
  return json({ link: result.link, token: result.token });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{ id?: string }>(req);
  if (!body?.id) return err(400, "BAD_REQUEST");
  const result = await revokeInviteLink(user, id, body.id);
  if ("error" in result) {
    if (result.error === "forbidden") return err(403, "FORBIDDEN");
    return err(404, "NOT_FOUND");
  }
  return json({ ok: true });
}
