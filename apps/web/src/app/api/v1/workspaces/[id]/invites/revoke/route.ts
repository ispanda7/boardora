import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { revokeInvite } from "@/lib/server/workspaces";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{ email?: string }>(req);
  if (!body?.email) return err(400, "BAD_REQUEST");
  const result = await revokeInvite(user, id, body.email);
  if ("error" in result) return err(403, "FORBIDDEN");
  return json({ ok: true });
}
