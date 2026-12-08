import { err, json, readJson } from "@/lib/http";
import { currentSessionId, currentUser, listUserSessions, revokeUserSession } from "@/lib/session";

export async function GET() {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const current = await currentSessionId();
  return json({ sessions: await listUserSessions(user.id, current) });
}

export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const body = await readJson<{ id?: string }>(req);
  if (!body?.id) return err(400, "BAD_REQUEST");
  const current = await currentSessionId();
  if (body.id === current) return err(400, "CURRENT_SESSION", "Use sign out to end this session");
  const ok = await revokeUserSession(user.id, body.id);
  if (!ok) return err(404, "NOT_FOUND");
  return json({ ok: true });
}
