import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { createComment, listComments } from "@/lib/server/comments";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const comments = await listComments(user, id);
  if (!comments) return err(404, "NOT_FOUND");
  return json(comments);
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{ body?: string }>(req);
  if (!body || typeof body.body !== "string") return err(400, "BAD_REQUEST");
  const result = await createComment(user, id, body.body);
  if ("error" in result) {
    if (result.error === "not_found") return err(404, "NOT_FOUND");
    if (result.error === "forbidden") return err(403, "FORBIDDEN");
    return err(400, "BAD_REQUEST");
  }
  return json(result, 201);
}
