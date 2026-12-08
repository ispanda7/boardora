import { err, json } from "@/lib/http";
import { avatarColor, avatarInitials } from "@/lib/avatar-color";
import {
  COLLAB_SECRET_ID,
  collabConnectionReadOnly,
  collabDocName,
  parseCollabDocName,
  signCollabTicket,
} from "@/lib/collab-ticket";
import { query } from "@/lib/db";
import { getOrCreateAppSecret } from "@/lib/server/app-secrets";
import { membershipRole } from "@/lib/server/workspaces";
import { currentUser } from "@/lib/session";

function collabWsUrl(): string {
  if (process.env.COLLAB_WS_URL?.trim()) return process.env.COLLAB_WS_URL.trim();
  const port = process.env.COLLAB_PORT?.trim() || "3101";
  return `ws://127.0.0.1:${port}`;
}

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const url = new URL(req.url);
  const raw = url.searchParams.get("doc")?.trim() ?? "";
  const parsed = parseCollabDocName(raw);
  if (!parsed) return err(400, "BAD_REQUEST");

  let workspaceId: string | null = null;
  if (parsed.kind === "doc") {
    const { rows } = await query<{ workspace_id: string }>(`SELECT workspace_id FROM docs WHERE id = $1`, [
      parsed.id,
    ]);
    workspaceId = rows[0]?.workspace_id ?? null;
  } else {
    const { rows } = await query<{ workspace_id: string }>(`SELECT workspace_id FROM boards WHERE id = $1`, [
      parsed.id,
    ]);
    workspaceId = rows[0]?.workspace_id ?? null;
  }
  if (!workspaceId) return err(404, "NOT_FOUND");

  const role = await membershipRole(workspaceId, user.id);
  if (!role) return err(403, "FORBIDDEN");

  const readOnly = collabConnectionReadOnly(role);
  const docName = collabDocName(parsed.kind, parsed.id);
  const name = avatarInitials(user.email);
  const secret = await getOrCreateAppSecret(COLLAB_SECRET_ID);
  const ticket = signCollabTicket(secret, {
    doc: docName,
    uid: user.id,
    email: user.email,
    name,
    ro: readOnly ? 1 : 0,
  });

  return json({
    ticket,
    url: collabWsUrl(),
    doc: docName,
    readOnly,
    user: {
      id: user.id,
      email: user.email,
      name,
      color: avatarColor(user.email),
    },
  });
}
