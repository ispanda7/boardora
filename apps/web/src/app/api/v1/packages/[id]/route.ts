import { err, json } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { getPackage } from "@/lib/server/packages";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const pkg = await getPackage(user, id);
  if (!pkg) return err(404, "NOT_FOUND");
  return json(pkg);
}
