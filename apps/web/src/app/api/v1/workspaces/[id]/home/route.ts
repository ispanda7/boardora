import { err, json } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { getWorkspaceHome } from "@/lib/server/home";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  try {
    const home = await getWorkspaceHome(user, id);
    if (!home) return err(404, "NOT_FOUND");
    return json(home);
  } catch (e) {
    const message = e instanceof Error ? e.message : "HOME_ERROR";
    console.error("getWorkspaceHome failed", message);
    return err(500, "HOME_ERROR", message);
  }
}
