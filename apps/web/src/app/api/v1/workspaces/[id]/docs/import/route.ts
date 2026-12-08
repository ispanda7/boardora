import { parseJsonText, readTextLimited } from "@/lib/body-limit";
import { markdownTitle, markdownToDoc } from "@/lib/doc-import";
import { err, json } from "@/lib/http";
import { isUuid } from "@/lib/ids";
import { createDoc } from "@/lib/server/docs";
import { currentUser } from "@/lib/session";

/** Body: `{ title?, markdown }`. Title defaults to the first heading, then "Imported doc". */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  if (!isUuid(id)) return err(404, "NOT_FOUND");
  const limited = await readTextLimited(req);
  if (!limited.ok) return err(413, "PAYLOAD_TOO_LARGE");
  const body = parseJsonText<{ title?: unknown; markdown?: unknown }>(limited.text);
  if (!body || typeof body.markdown !== "string") return err(400, "BAD_REQUEST");
  const title =
    (typeof body.title === "string" && body.title.trim()) || markdownTitle(body.markdown) || "Imported doc";
  const doc = await createDoc(user, id, title.slice(0, 120), undefined, markdownToDoc(body.markdown));
  if (!doc) return err(403, "FORBIDDEN");
  return json(doc, 201);
}