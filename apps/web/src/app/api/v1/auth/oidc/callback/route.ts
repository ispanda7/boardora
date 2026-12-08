import { NextResponse } from "next/server";
import { handleOidcCallback, OIDC_FLOW_COOKIE, oidcEnv } from "@/lib/server/oidc";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";

function clientIp(req: Request): string {
  const xf = req.headers.get("x-forwarded-for");
  if (xf) return xf.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") || "local";
}

function clearFlow(res: NextResponse) {
  res.cookies.set(OIDC_FLOW_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

/** Prefer APP_BASE_URL so redirects never use 0.0.0.0 from the listen address. */
function appOrigin(reqUrl: URL): string {
  const env = oidcEnv();
  if (env?.appBase) return env.appBase;
  if (reqUrl.hostname === "0.0.0.0") return `http://localhost:${reqUrl.port || "3100"}`;
  return reqUrl.origin;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = appOrigin(url);
  const cookie = req.headers.get("cookie") || "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${OIDC_FLOW_COOKIE}=([^;]+)`));
  const token = match?.[1] ? decodeURIComponent(match[1]) : undefined;

  const result = await handleOidcCallback(url, token, {
    userAgent: req.headers.get("user-agent") || undefined,
    ip: clientIp(req),
  });

  if (result.ok) {
    const res = NextResponse.redirect(new URL(result.next, origin), 302);
    res.cookies.set(SESSION_COOKIE, result.sessionId, sessionCookieOptions(true, result.sessionExpires));
    clearFlow(res);
    return res;
  }

  const ws = result.workspaceId || "";
  const dest =
    result.code === "NEED_INVITE" || result.code === "IDENTITY_EMAIL_MISMATCH"
      ? `/login/${ws}?sso=need_invite`
      : ws
        ? `/login/${ws}?sso=error&code=${encodeURIComponent(result.code)}`
        : `/workspaces?sso=error`;
  const res = NextResponse.redirect(new URL(dest, origin), 302);
  clearFlow(res);
  return res;
}
