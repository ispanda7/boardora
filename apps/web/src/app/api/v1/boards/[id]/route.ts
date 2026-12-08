import { err, json } from "@/lib/http";
import { parseJsonText, readTextLimited } from "@/lib/body-limit";
import { currentUser } from "@/lib/session";
import { currentUserFromRequest } from "@/lib/server/auth-user";
import { getBoard, saveBoard } from "@/lib/server/boards";
import type { BoardScene } from "@/lib/boards";
import { boardSaveHasPayload } from "@/lib/save-body";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(req);
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const board = await getBoard(user, id);
  if (!board) return err(404, "NOT_FOUND");
  return json(board);
}

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const limited = await readTextLimited(req);
  if (!limited.ok) return err(413, "PAYLOAD_TOO_LARGE");
  const body = parseJsonText<{
    scene?: BoardScene;
    name?: string;
    description?: string;
    base_revision?: number;
  }>(limited.text);
  if (!body || typeof body.base_revision !== "number") return err(400, "BAD_REQUEST");
  const baseRevision = body.base_revision;
  const fields = { scene: body.scene, name: body.name, description: body.description, base_revision: baseRevision };
  if (!boardSaveHasPayload(fields)) return err(400, "BAD_REQUEST");
  if (body.name !== undefined && (typeof body.name !== "string" || !body.name.trim() || body.name.length > 80)) {
    return err(400, "BAD_REQUEST");
  }
  try {
    const result = await saveBoard(
      user,
      id,
      { scene: body.scene, name: body.name, description: body.description },
      baseRevision,
    );
    if ("conflict" in result) return json(result, 409);
    return json(result);
  } catch (e) {
    if ((e as Error).message === "not found") return err(404, "NOT_FOUND");
    if ((e as Error).message === "forbidden") return err(403, "FORBIDDEN");
    if ((e as Error).message === "bad request") return err(400, "BAD_REQUEST");
    throw e;
  }
}
