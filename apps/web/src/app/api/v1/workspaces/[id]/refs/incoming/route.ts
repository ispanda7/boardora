import { err, json } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { incomingRefs } from "@/lib/server/boards";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const objectId = new URL(req.url).searchParams.get("object_id");
  if (!objectId) return err(400, "BAD_REQUEST");
  return json(await incomingRefs(user, id, objectId));
}
