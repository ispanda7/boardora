import { err, json } from "@/lib/http";
import type { JSONContent } from "@tiptap/react";
import { parseJsonText, readTextLimited } from "@/lib/body-limit";
import { currentUser } from "@/lib/session";
import { currentUserFromRequest } from "@/lib/server/auth-user";
import { getDoc, saveDoc } from "@/lib/server/docs";
import { docSaveHasPayload } from "@/lib/save-body";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(req);
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const doc = await getDoc(user, id);
  if (!doc) return err(404, "NOT_FOUND");
  return json(doc);
}

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const limited = await readTextLimited(req);
  if (!limited.ok) return err(413, "PAYLOAD_TOO_LARGE");
  const body = parseJsonText<{ content?: JSONContent; title?: string; base_revision?: number }>(limited.text);
  if (!body || typeof body.base_revision !== "number") return err(400, "BAD_REQUEST");
  const baseRevision = body.base_revision;
  const fields = { content: body.content, title: body.title, base_revision: baseRevision };
  if (!docSaveHasPayload(fields)) return err(400, "BAD_REQUEST");
  if (body.title !== undefined && (typeof body.title !== "string" || !body.title.trim() || body.title.length > 120)) {
    return err(400, "BAD_REQUEST");
  }
  try {
    const result = await saveDoc(user, id, { content: body.content, title: body.title }, baseRevision);
    if ("conflict" in result) return json(result, 409);
    return json(result);
  } catch (e) {
    if ((e as Error).message === "not found") return err(404, "NOT_FOUND");
    if ((e as Error).message === "forbidden") return err(403, "FORBIDDEN");
    if ((e as Error).message === "bad request") return err(400, "BAD_REQUEST");
    throw e;
  }
}
