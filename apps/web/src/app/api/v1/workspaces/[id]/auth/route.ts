import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import {
  getAuthConfig,
  getWorkspacePublic,
  saveAuthMethod,
  setAuthEnabled,
  setSsoRequired,
  setSsoSignup,
  testAuthMethod,
} from "@/lib/server/workspaces";
import type { AuthMethod } from "@/lib/auth-config";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const pub = await getWorkspacePublic(id);
  if (!pub) return err(404, "NOT_FOUND");
  return json(await getAuthConfig(id));
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{
    action?: "save" | "test" | "enable" | "sso" | "sso_signup";
    method?: AuthMethod;
    client_id?: string;
    secret?: string;
    enabled?: boolean;
    sso_required?: boolean;
    sso_signup?: boolean;
  }>(req);
  if (!body?.action) return err(400, "BAD_REQUEST");
  if (body.action === "save" && body.method) {
    return json(await saveAuthMethod(user, id, body.method, { client_id: body.client_id ?? "", secret: body.secret }));
  }
  if (body.action === "test" && body.method) {
    return json(await testAuthMethod(user, id, body.method));
  }
  if (body.action === "enable" && body.method && typeof body.enabled === "boolean") {
    return json(await setAuthEnabled(user, id, body.method, body.enabled));
  }
  if (body.action === "sso" && typeof body.sso_required === "boolean") {
    return json(await setSsoRequired(user, id, body.sso_required));
  }
  if (body.action === "sso_signup" && typeof body.sso_signup === "boolean") {
    return json(await setSsoSignup(user, id, body.sso_signup));
  }
  return err(400, "BAD_REQUEST");
}
