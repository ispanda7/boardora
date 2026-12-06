import { err, json } from "@/lib/http";
import { currentUser } from "@/lib/session";

export async function GET() {
  const u = await currentUser();
  if (!u) return err(401, "UNAUTHORIZED");
  return json({ id: u.id, email: u.email });
}
