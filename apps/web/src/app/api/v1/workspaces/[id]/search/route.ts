import { err, json } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { searchWorkspace } from "@/lib/server/home";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const result = await searchWorkspace(user, id, q);
  if (!result) return err(404, "NOT_FOUND");
  return json(result);
}
