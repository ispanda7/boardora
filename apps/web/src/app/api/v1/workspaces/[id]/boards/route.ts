import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { createBoard, listBoards } from "@/lib/server/boards";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  return json(await listBoards(user, id));
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{ name?: string; description?: string }>(req);
  if (!body?.name) return err(400, "BAD_REQUEST");
  const board = await createBoard(user, id, { name: body.name, description: body.description ?? "" });
  if (!board) return err(403, "FORBIDDEN");
  return json(board, 201);
}
