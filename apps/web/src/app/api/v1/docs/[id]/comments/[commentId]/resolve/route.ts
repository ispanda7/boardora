import { err, json } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { resolveComment } from "@/lib/server/comments";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string; commentId: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id, commentId } = await ctx.params;
  const result = await resolveComment(user, id, commentId);
  if ("error" in result) {
    if (result.error === "not_found") return err(404, "NOT_FOUND");
    return err(403, "FORBIDDEN");
  }
  return json(result);
}
