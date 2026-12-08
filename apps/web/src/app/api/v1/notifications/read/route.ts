import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { markNotificationsRead } from "@/lib/server/notifications";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const body = await readJson<{ ids?: string[]; all?: boolean }>(req);
  return json(await markNotificationsRead(user, { ids: body?.ids, all: body?.all }));
}
