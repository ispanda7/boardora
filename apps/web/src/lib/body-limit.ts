/** Reject oversized JSON request bodies before parsing. */

export const MAX_JSON_BODY_BYTES = 5 * 1024 * 1024;

export type BodyLimitResult = { ok: true; text: string } | { ok: false; status: 413 };

export async function readTextLimited(req: Request, maxBytes = MAX_JSON_BODY_BYTES): Promise<BodyLimitResult> {
  const header = req.headers.get("content-length");
  if (header) {
    const n = Number(header);
    if (Number.isFinite(n) && n > maxBytes) return { ok: false, status: 413 };
  }
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.byteLength > maxBytes) return { ok: false, status: 413 };
  return { ok: true, text: buf.toString("utf8") };
}

export function parseJsonText<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
