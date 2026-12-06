import { err, json } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { compareLastPackage } from "@/lib/server/packages";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const result = await compareLastPackage(user, id);
  if (result && "error" in result) return err(404, "NOT_FOUND");
  if (!result) return err(404, "NOT_FOUND");
  return json(result);
}
