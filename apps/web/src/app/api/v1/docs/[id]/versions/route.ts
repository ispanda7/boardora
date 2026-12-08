import { err, json } from "@/lib/http";
import { isUuid } from "@/lib/ids";
import { currentUserFromRequest } from "@/lib/server/auth-user";
import { listDocVersions } from "@/lib/server/docs";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(req);
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  if (!isUuid(id)) return err(404, "NOT_FOUND");
  const versions = await listDocVersions(user, id);
  if (!versions) return err(404, "NOT_FOUND");
  return json(versions);
}