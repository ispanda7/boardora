import { err, json } from "@/lib/http";
import { isUuid } from "@/lib/ids";
import { currentUserFromRequest } from "@/lib/server/auth-user";
import { comparePackages } from "@/lib/server/packages";

/** GET ?other=<package uuid>. Diff of this package against `other` (same shape as compare-last). */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(req);
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const other = new URL(req.url).searchParams.get("other") ?? "";
  if (!isUuid(id) || !isUuid(other)) return err(400, "BAD_REQUEST");
  const result = await comparePackages(user, id, other);
  if ("error" in result) return err(404, "NOT_FOUND");
  return json(result);
}