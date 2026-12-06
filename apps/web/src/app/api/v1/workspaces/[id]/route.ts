import { err, json } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { getWorkspace, getWorkspacePublic } from "@/lib/server/workspaces";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await currentUser();
  if (user) {
    const ws = await getWorkspace(user, id);
    if (ws) return json(ws);
  }
  const pub = await getWorkspacePublic(id);
  if (!pub) return err(404, "NOT_FOUND");
  // Public minimal payload for login page when not a member yet / not logged in
  return json({ id: pub.id, name: pub.name, my_role: "viewer", members: [] });
}
