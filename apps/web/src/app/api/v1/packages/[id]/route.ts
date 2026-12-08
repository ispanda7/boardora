import { err, json } from "@/lib/http";
import { currentUserFromRequest } from "@/lib/server/auth-user";
import { deletePackage, getPackage } from "@/lib/server/packages";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(req);
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const pkg = await getPackage(user, id);
  if (!pkg) return err(404, "NOT_FOUND");
  return json(pkg);
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(req);
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const result = await deletePackage(user, id);
  if (result === "not_found") return err(404, "NOT_FOUND");
  if (result === "forbidden") return err(403, "FORBIDDEN");
  return json({ ok: true });
}
