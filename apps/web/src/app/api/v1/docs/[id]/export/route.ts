import { docToHtml, docToMarkdown, safeFilename } from "@/lib/doc-export";
import { err } from "@/lib/http";
import { isUuid } from "@/lib/ids";
import { currentUserFromRequest } from "@/lib/server/auth-user";
import { getDoc } from "@/lib/server/docs";
import { attachment } from "@/lib/server/download";

/** GET ?format=md|html (default md). Attachment download. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(req);
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  if (!isUuid(id)) return err(404, "NOT_FOUND");
  const format = new URL(req.url).searchParams.get("format") ?? "md";
  if (format !== "md" && format !== "html") return err(400, "BAD_REQUEST", "format must be md or html");
  const doc = await getDoc(user, id);
  if (!doc) return err(404, "NOT_FOUND");
  const base = safeFilename(doc.title, "doc");
  if (format === "html") {
    return attachment(docToHtml(doc.title, doc.content), `${base}.html`, "text/html; charset=utf-8");
  }
  return attachment(docToMarkdown(doc.content), `${base}.md`, "text/markdown; charset=utf-8");
}