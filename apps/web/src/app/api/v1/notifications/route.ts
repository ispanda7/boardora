import { err, json } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { listNotifications } from "@/lib/server/notifications";

export async function GET() {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  return json(await listNotifications(user));
}
