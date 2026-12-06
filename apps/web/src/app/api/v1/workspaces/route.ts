import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { createWorkspace, listWorkspaces } from "@/lib/server/workspaces";

export async function GET() {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  return json(await listWorkspaces(user));
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const body = await readJson<{ name?: string }>(req);
  if (!body?.name) return err(400, "BAD_REQUEST");
  const result = await createWorkspace(user, body.name);
  if (!result.ok) return json(result, 400);
  return json(result, 201);
}
