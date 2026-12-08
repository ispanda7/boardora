import { err } from "@/lib/http";
import { isUuid } from "@/lib/ids";
import { packageToMarkdown } from "@/lib/package-export";
import { currentUserFromRequest } from "@/lib/server/auth-user";
import { attachment } from "@/lib/server/download";
import { exportPackage } from "@/lib/server/packages";
import { safeFilename } from "@/lib/doc-export";

/** GET ?format=json|md (default json). Attachment download. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(req);
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  if (!isUuid(id)) return err(404, "NOT_FOUND");
  const format = new URL(req.url).searchParams.get("format") ?? "json";
  if (format !== "json" && format !== "md") return err(400, "BAD_REQUEST", "format must be json or md");
  const pkg = await exportPackage(user, id);
  if (!pkg) return err(404, "NOT_FOUND");
  const base = `${safeFilename(pkg.name, "package")}-${pkg.id.slice(0, 8)}`;
  if (format === "md") return attachment(packageToMarkdown(pkg), `${base}.md`, "text/markdown; charset=utf-8");
  return attachment(JSON.stringify(pkg, null, 2), `${base}.json`, "application/json; charset=utf-8");
}