import { normalizeImportedBoard } from "@/lib/board-import";
import { parseJsonText, readTextLimited } from "@/lib/body-limit";
import { err, json } from "@/lib/http";
import { isUuid } from "@/lib/ids";
import { importBoard } from "@/lib/server/boards";
import { currentUser } from "@/lib/session";

/** Body: `{ name?, scene }` or an `.excalidraw` file `{ type, elements, appState }`. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  if (!isUuid(id)) return err(404, "NOT_FOUND");
  const limited = await readTextLimited(req);
  if (!limited.ok) return err(413, "PAYLOAD_TOO_LARGE");
  const parsed = normalizeImportedBoard(parseJsonText<unknown>(limited.text));
  if (!parsed) return err(400, "BAD_REQUEST", "Not a valid board or .excalidraw file");
  const board = await importBoard(user, id, { name: parsed.name ?? "Imported board", scene: parsed.scene });
  if (!board) return err(403, "FORBIDDEN");
  return json(board, 201);
}