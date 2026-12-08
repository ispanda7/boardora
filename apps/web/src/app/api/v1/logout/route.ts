import { json } from "@/lib/http";
import { buildEndSessionUrl } from "@/lib/server/oidc";
import { destroySession } from "@/lib/session";

export async function POST() {
  const { idToken, authVia } = await destroySession();
  let end_session_url: string | null = null;
  if (authVia === "oidc") {
    end_session_url = await buildEndSessionUrl(idToken);
  }
  return json({ ok: true, end_session_url });
}
