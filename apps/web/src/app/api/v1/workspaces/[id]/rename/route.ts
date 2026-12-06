import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { renameWorkspace } from "@/lib/server/workspaces";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{ name?: string }>(req);
  if (typeof body?.name !== "string") return err(400, "BAD_REQUEST");
  const result = await renameWorkspace(user, id, body.name);
  if ("error" in result) return err(403, "FORBIDDEN");
  if (!result.ok) return json(result, 400);
  return json({ ok: true });
}
