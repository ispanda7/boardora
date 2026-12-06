import { err, json } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { startRun } from "@/lib/server/packages";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const result = await startRun(user, id);
  if ("error" in result) {
    if (result.error === "changed") return err(409, "changed");
    if (result.error === "not_found") return err(404, "NOT_FOUND");
    return err(403, "FORBIDDEN");
  }
  return json(result, 201);
}
