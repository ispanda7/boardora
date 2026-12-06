import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { createDoc, listDocs } from "@/lib/server/docs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  return json(await listDocs(user, id));
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{ title?: string }>(req);
  if (!body?.title) return err(400, "BAD_REQUEST");
  const doc = await createDoc(user, id, body.title);
  if (!doc) return err(403, "FORBIDDEN");
  return json(doc, 201);
}
