import { createHmac, timingSafeEqual } from "crypto";
import type { MemberRole } from "./workspace";
import { can } from "./permissions";

export type CollabDocKind = "doc" | "board";

export type CollabTicketPayload = {
  doc: string;
  uid: string;
  email: string;
  name: string;
  ro: 0 | 1;
  exp: number;
};

const TICKET_TTL_MS = 5 * 60_000;

/** editors+ write; commenter/viewer/sender (and anyone without edit) are read-only. */
export function collabConnectionReadOnly(role: MemberRole): boolean {
  return !can(role, "edit");
}

export function parseCollabDocName(raw: string): { kind: CollabDocKind; id: string } | null {
  const m = /^(doc|board):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(raw.trim());
  if (!m) return null;
  return { kind: m[1]!.toLowerCase() as CollabDocKind, id: m[2]!.toLowerCase() };
}

export function collabDocName(kind: CollabDocKind, id: string): string {
  return `${kind}:${id}`;
}

function b64url(buf: Buffer | string): string {
  const b = typeof buf === "string" ? Buffer.from(buf, "utf8") : buf;
  return b.toString("base64url");
}

function signRaw(secret: string, data: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

export function signCollabTicket(
  secret: string,
  input: Omit<CollabTicketPayload, "exp"> & { exp?: number },
): string {
  const payload: CollabTicketPayload = {
    doc: input.doc,
    uid: input.uid,
    email: input.email,
    name: input.name,
    ro: input.ro,
    exp: input.exp ?? Date.now() + TICKET_TTL_MS,
  };
  const body = b64url(JSON.stringify(payload));
  return `${body}.${signRaw(secret, body)}`;
}

export function verifyCollabTicket(secret: string, ticket: string, now = Date.now()): CollabTicketPayload | null {
  const parts = ticket.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = signRaw(secret, body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as CollabTicketPayload;
    if (!payload?.doc || !payload.uid || typeof payload.exp !== "number") return null;
    if (payload.exp < now) return null;
    if (payload.ro !== 0 && payload.ro !== 1) return null;
    if (!parseCollabDocName(payload.doc)) return null;
    return payload;
  } catch {
    return null;
  }
}

export const COLLAB_SECRET_ID = "collab_hmac";
