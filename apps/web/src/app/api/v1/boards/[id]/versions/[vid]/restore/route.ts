import { err, json } from "@/lib/http";
import { isUuid } from "@/lib/ids";
import { currentUser } from "@/lib/session";
import { restoreBoardVersion } from "@/lib/server/boards";

/** Saves the snapshot as a NEW revision (history is never rewritten). Returns `{ revision }`. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string; vid: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id, vid } = await ctx.params;
  if (!isUuid(id) || !isUuid(vid)) return err(404, "NOT_FOUND");
  const r = await restoreBoardVersion(user, id, vid);
  if ("error" in r) {
    if (r.error === "forbidden") return err(403, "FORBIDDEN");
    if (r.error === "conflict") return json({ conflict: true, revision: r.revision }, 409);
    return err(404, "NOT_FOUND");
  }
  return json(r);
}