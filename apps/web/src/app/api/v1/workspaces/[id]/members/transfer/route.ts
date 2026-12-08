import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { transferOwnership } from "@/lib/server/workspaces";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{ email?: string }>(req);
  if (!body?.email) return err(400, "BAD_REQUEST");
  const result = await transferOwnership(user, id, body.email);
  if ("error" in result) {
    if (result.error === "forbidden") return err(403, "FORBIDDEN");
    if (result.error === "self") return err(400, "SELF");
    if (result.error === "not_member") return err(404, "NOT_MEMBER");
    return err(404, "NOT_FOUND");
  }
  return json({ ok: true });
}
