import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { getUserPrefs, upsertUserPrefs, type UserPrefs } from "@/lib/server/user-prefs";

export async function GET() {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  return json(await getUserPrefs(user.id));
}

export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const body = await readJson<Record<string, unknown>>(req);
  if (!body || typeof body !== "object") return err(400, "BAD_REQUEST");
  const patch: Partial<UserPrefs> = {};
  if ("theme" in body) {
    if (body.theme !== "light" && body.theme !== "dark" && body.theme !== "system") return err(400, "BAD_REQUEST");
    patch.theme = body.theme;
  }
  if ("locale" in body) {
    if (body.locale !== "en" && body.locale !== "th") return err(400, "BAD_REQUEST");
    patch.locale = body.locale;
  }
  for (const k of ["email_invites", "email_mentions"] as const) {
    if (k in body) {
      if (typeof body[k] !== "boolean") return err(400, "BAD_REQUEST");
      patch[k] = body[k] as boolean;
    }
  }
  return json(await upsertUserPrefs(user.id, patch));
}
