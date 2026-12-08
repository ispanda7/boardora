import { err, json, readJson } from "@/lib/http";
import { createPat, listPats } from "@/lib/server/auth-user";
import { currentUser } from "@/lib/session";

const MAX_ACTIVE_TOKENS = 50;

/** Token management requires a session cookie: a PAT must not be able to mint more PATs. */
export async function GET() {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  return json({ tokens: await listPats(user.id) });
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const body = await readJson<{ name?: unknown }>(req);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 80) return err(400, "BAD_REQUEST", "Name must be 1-80 characters");
  if ((await listPats(user.id)).length >= MAX_ACTIVE_TOKENS) return err(400, "TOO_MANY_TOKENS");
  return json(await createPat(user.id, name), 201);
}
