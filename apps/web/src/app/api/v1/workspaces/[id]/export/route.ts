import { err } from "@/lib/http";
import { isUuid } from "@/lib/ids";
import { currentUserFromRequest } from "@/lib/server/auth-user";
import { attachment } from "@/lib/server/download";
import { exportWorkspaceZip } from "@/lib/server/export";

/** Owner/admin only. Zip: manifest.json + boards/*.json + docs/*.json. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(req);
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  if (!isUuid(id)) return err(404, "NOT_FOUND");
  const r = await exportWorkspaceZip(user, id);
  if ("error" in r) return r.error === "forbidden" ? err(403, "FORBIDDEN") : err(404, "NOT_FOUND");
  return attachment(new Uint8Array(r.buffer), r.name, "application/zip");
}