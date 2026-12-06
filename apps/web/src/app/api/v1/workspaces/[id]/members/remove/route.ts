import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { removeMember } from "@/lib/server/workspaces";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{ email?: string }>(req);
  if (!body?.email) return err(400, "BAD_REQUEST");
  const result = await removeMember(user, id, body.email);
  if ("error" in result) {
    if (result.error === "last_owner") return err(409, "LAST_OWNER");
    if (result.error === "not_found") return err(404, "NOT_FOUND");
    return err(403, "FORBIDDEN");
  }
  return json({ ok: true });
}
