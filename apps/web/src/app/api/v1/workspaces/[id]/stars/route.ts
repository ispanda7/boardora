import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { addStar, listStars, removeStar, type StarObjectType } from "@/lib/server/stars";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  return json({ stars: await listStars(user, id) });
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{ object_type?: StarObjectType; object_id?: string }>(req);
  if (!body?.object_type || !body.object_id) return err(400, "BAD_REQUEST");
  const result = await addStar(user, id, body.object_type, body.object_id);
  if ("error" in result) {
    if (result.error === "not_found") return err(404, "NOT_FOUND");
    return err(403, "FORBIDDEN");
  }
  return json({ ok: true });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const object_type = url.searchParams.get("object_type") as StarObjectType | null;
  const object_id = url.searchParams.get("object_id");
  if (!object_type || !object_id) return err(400, "BAD_REQUEST");
  const result = await removeStar(user, id, object_type, object_id);
  if ("error" in result) return err(403, "FORBIDDEN");
  return json({ ok: true });
}
