import { err, json } from "@/lib/http";
import { isUuid } from "@/lib/ids";
import { currentUserFromRequest } from "@/lib/server/auth-user";
import { getBoardVersion } from "@/lib/server/boards";

export async function GET(req: Request, ctx: { params: Promise<{ id: string; vid: string }> }) {
  const user = await currentUserFromRequest(req);
  if (!user) return err(401, "UNAUTHORIZED");
  const { id, vid } = await ctx.params;
  if (!isUuid(id) || !isUuid(vid)) return err(404, "NOT_FOUND");
  const v = await getBoardVersion(user, id, vid);
  if (!v) return err(404, "NOT_FOUND");
  return json(v);
}