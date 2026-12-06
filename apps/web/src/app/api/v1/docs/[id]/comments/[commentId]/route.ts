import { err, json } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { deleteComment } from "@/lib/server/comments";

/** DELETE /api/v1/docs/:id/comments/:commentId — author or workspace owner. CSRF via middleware Origin check. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; commentId: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id, commentId } = await ctx.params;
  const result = await deleteComment(user, id, commentId);
  if ("error" in result) {
    if (result.error === "not_found") return err(404, "NOT_FOUND");
    return err(403, "FORBIDDEN");
  }
  return json({ ok: true });
}
