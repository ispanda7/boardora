/** Reject cross-origin state-changing browser requests. */

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

function hostOf(value: string): string | null {
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Returns an error code when Origin is present and does not match the request Host.
 * Missing Origin (non-browser / same-site navigations) is allowed.
 */
export function csrfViolation(req: Request): "CSRF" | null {
  if (SAFE.has(req.method.toUpperCase())) return null;
  const origin = req.headers.get("origin");
  if (!origin) return null;
  const originHost = hostOf(origin);
  const headerHost = req.headers.get("host")?.toLowerCase() ?? null;
  const reqHost = headerHost || hostOf(req.url);
  if (!originHost || !reqHost) return "CSRF";
  if (originHost !== reqHost) return "CSRF";
  return null;
}
