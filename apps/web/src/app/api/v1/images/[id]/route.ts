import { createHash } from "crypto";
import { err } from "@/lib/http";
import { query } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { getObject, type StorageDriver } from "@/lib/server/storage";
import { membershipRole } from "@/lib/server/workspaces";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const { rows } = await query<{
    workspace_id: string;
    content_type: string;
    storage_key: string;
    storage_driver: string;
  }>(`SELECT workspace_id, content_type, storage_key, storage_driver FROM images WHERE id = $1`, [id]);
  const img = rows[0];
  if (!img) return err(404, "NOT_FOUND");
  if (!(await membershipRole(img.workspace_id, user.id))) return err(403, "FORBIDDEN");
  const driver = (img.storage_driver === "s3" ? "s3" : "local") as StorageDriver;
  const { body } = await getObject(img.storage_key, driver);
  const etag = `"${createHash("sha256").update(body).digest("hex").slice(0, 32)}"`;
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": img.content_type,
      "Cache-Control": "private, max-age=3600",
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}
