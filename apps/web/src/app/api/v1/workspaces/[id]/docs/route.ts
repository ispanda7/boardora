import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { isDocTemplateId } from "@/lib/doc-templates";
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
  const body = await readJson<{ title?: string; template?: string }>(req);
  const template = body?.template;
  if (template !== undefined && !isDocTemplateId(template)) return err(400, "BAD_REQUEST", "Unknown template");
  // Title is required unless a template supplies a default one.
  if (!body || (body.title !== undefined && typeof body.title !== "string")) return err(400, "BAD_REQUEST");
  if (!body.title?.trim() && !template) return err(400, "BAD_REQUEST");
  const doc = await createDoc(user, id, body.title ?? "", template);
  if (!doc) return err(403, "FORBIDDEN");
  return json(doc, 201);
}
