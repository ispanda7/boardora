import { NextResponse, type NextRequest } from "next/server";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

function normalizeHost(value: string): string {
  return value.trim().toLowerCase().replace(/\.+$/, "");
}

/** Reject cross-origin mutating requests to /api/v1 and rewritten /v1. */
export function middleware(req: NextRequest) {
  if (SAFE.has(req.method)) return NextResponse.next();
  const origin = req.headers.get("origin");
  if (!origin) return NextResponse.next();
  let originHost: string;
  try {
    originHost = normalizeHost(new URL(origin).host);
  } catch {
    return NextResponse.json({ error: "CSRF", message: "CSRF" }, { status: 403 });
  }
  const hostHeader = req.headers.get("host");
  const requestHost = normalizeHost(hostHeader || req.nextUrl.host);
  if (!requestHost || originHost !== requestHost) {
    return NextResponse.json({ error: "CSRF", message: "CSRF" }, { status: 403 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/v1/:path*", "/v1/:path*"],
};
