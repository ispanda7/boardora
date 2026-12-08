import { NextResponse } from "next/server";
import { err } from "@/lib/http";
import { buildOidcStart, OIDC_FLOW_COOKIE } from "@/lib/server/oidc";
import { getWorkspacePublic } from "@/lib/server/workspaces";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const workspace = url.searchParams.get("workspace")?.trim() || "";
  const next = url.searchParams.get("next");
  if (!workspace) return err(400, "BAD_REQUEST", "workspace required");
  const pub = await getWorkspacePublic(workspace);
  if (!pub) return err(404, "NOT_FOUND");

  try {
    const started = await buildOidcStart({ workspaceId: workspace, next });
    const res = NextResponse.redirect(started.url, 302);
    res.cookies.set(OIDC_FLOW_COOKIE, started.cookieValue, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: started.maxAge,
    });
    return res;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "OIDC_ERROR";
    if (msg === "SSO_DISABLED") return err(400, "SSO_DISABLED", "SSO is not enabled for this workspace");
    if (msg === "OIDC_NOT_CONFIGURED") return err(503, "OIDC_NOT_CONFIGURED");
    return err(500, "OIDC_ERROR");
  }
}
