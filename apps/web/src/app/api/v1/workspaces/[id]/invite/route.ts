import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { inviteMembers } from "@/lib/server/workspaces";
import type { InviteRole } from "@/lib/workspace";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{ emails?: string[]; role?: InviteRole; message?: string }>(req);
  if (!body?.emails || !body.role) return err(400, "BAD_REQUEST");
  return json(await inviteMembers(user, id, body.emails, body.role, body.message));
}
