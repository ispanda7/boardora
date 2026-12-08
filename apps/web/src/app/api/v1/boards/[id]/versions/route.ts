import { err, json } from "@/lib/http";
import { isUuid } from "@/lib/ids";
import { currentUser } from "@/lib/session";
import { currentUserFromRequest } from "@/lib/server/auth-user";
import { listBoardVersions, snapshotBoard } from "@/lib/server/boards";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(req);
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  if (!isUuid(id)) return err(404, "NOT_FOUND");
  const versions = await listBoardVersions(user, id);
  if (!versions) return err(404, "NOT_FOUND");
  return json(versions);
}

/** Manual snapshot of the current scene. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  if (!isUuid(id)) return err(404, "NOT_FOUND");
  const r = await snapshotBoard(user, id);
  if ("error" in r) return r.error === "forbidden" ? err(403, "FORBIDDEN") : err(404, "NOT_FOUND");
  return json(r, 201);
}