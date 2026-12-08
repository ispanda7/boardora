import { err, json } from "@/lib/http";
import { isUuid } from "@/lib/ids";
import { currentUserFromRequest } from "@/lib/server/auth-user";
import { diffDocVersions } from "@/lib/server/docs";

/** GET ?a=<versionId|current>&b=<versionId|current>  (a = older, b = newer). */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(req);
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const sp = new URL(req.url).searchParams;
  const a = sp.get("a") ?? "";
  const b = sp.get("b") ?? "";
  const ok = (v: string) => v === "current" || isUuid(v);
  if (!isUuid(id) || !ok(a) || !ok(b)) return err(400, "BAD_REQUEST");
  const diff = await diffDocVersions(user, id, a, b);
  if (!diff) return err(404, "NOT_FOUND");
  return json(diff);
}