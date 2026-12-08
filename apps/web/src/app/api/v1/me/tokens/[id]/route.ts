import { err, json } from "@/lib/http";
import { revokePat } from "@/lib/server/auth-user";
import { currentUser } from "@/lib/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return err(404, "NOT_FOUND");
  if (!(await revokePat(user.id, id))) return err(404, "NOT_FOUND");
  return json({ ok: true });
}
