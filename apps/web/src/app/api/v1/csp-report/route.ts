import { summarizeCspReport } from "@/lib/csp-report";

/**
 * CSP violation sink (Report-Only). Unauthenticated by design: browsers send reports without cookies.
 * Accepts application/csp-report and application/json. Logs one summarised line with no PII
 * (blocked-uri host only, document-uri path only) and always answers 204.
 */
export async function POST(req: Request) {
  try {
    const text = (await req.text()).slice(0, 16_384);
    const line = summarizeCspReport(text);
    if (line) console.warn(line);
  } catch {
    /* ignore malformed reports */
  }
  return new Response(null, { status: 204 });
}