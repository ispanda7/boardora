/** Summarise a CSP violation report into one log line without PII (no query strings, no full URLs). */

function clean(s: unknown, max = 80): string {
  return typeof s === "string" ? s.replace(/[^\w.:\-/*'+ ]/g, "").slice(0, max) : "";
}

function hostOnly(u: unknown): string {
  if (typeof u !== "string" || !u) return "";
  // Keywords such as "inline", "eval", "data", "blob", "self".
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(u)) return clean(u.split(":")[0], 20);
  try {
    return clean(new URL(u).host, 100);
  } catch {
    return "";
  }
}

function pathOnly(u: unknown): string {
  if (typeof u !== "string" || !u) return "";
  try {
    return clean(new URL(u).pathname, 120);
  } catch {
    return "";
  }
}

type Raw = Record<string, unknown>;

export function summarizeCspReport(text: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  let r: Raw | undefined;
  if (Array.isArray(parsed)) {
    // Reporting API: [{ type: "csp-violation", body: { effectiveDirective, blockedURL, documentURL } }]
    const first = parsed.find((x) => x && typeof x === "object" && (x as Raw).type === "csp-violation") as Raw | undefined;
    const body = first?.body as Raw | undefined;
    if (body) {
      r = {
        "violated-directive": body.effectiveDirective ?? body.violatedDirective,
        "blocked-uri": body.blockedURL ?? body.blockedURI,
        "document-uri": body.documentURL ?? body.documentURI,
      };
    }
  } else if (parsed && typeof parsed === "object") {
    const inner = (parsed as Raw)["csp-report"];
    r = (inner && typeof inner === "object" ? inner : parsed) as Raw;
  }
  if (!r) return null;
  const directive = clean(r["violated-directive"] ?? r["effective-directive"]);
  if (!directive) return null;
  return `[csp-report] directive=${directive} blocked=${hostOnly(r["blocked-uri"]) || "-"} page=${pathOnly(r["document-uri"]) || "-"}`;
}
