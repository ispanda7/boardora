import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { setMemberRole } from "@/lib/server/workspaces";
import type { InviteRole } from "@/lib/workspace";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{ email?: string; role?: InviteRole }>(req);
  if (!body?.email || !body.role) return err(400, "BAD_REQUEST");
  const ok = await setMemberRole(user, id, body.email, body.role);
  return json({ ok });
}
