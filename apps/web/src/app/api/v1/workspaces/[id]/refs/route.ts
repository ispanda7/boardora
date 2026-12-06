import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { listTargets, resolveRefs } from "@/lib/server/refs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  return json(await listTargets(user, id));
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{ object_ids?: string[] }>(req);
  return json(await resolveRefs(user, id, body?.object_ids ?? []));
}
