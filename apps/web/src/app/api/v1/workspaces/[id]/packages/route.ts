import { err, json, readJson } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { createPackage, type Criterion, type PackageItem } from "@/lib/server/packages";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const body = await readJson<{ items?: PackageItem[]; criteria?: Criterion[] }>(req);
  if (!body?.items?.length) return err(400, "BAD_REQUEST");
  const result = await createPackage(user, id, {
    items: body.items,
    criteria: body.criteria ?? [
      { id: "AC-01", text: "Package is reproducible", object_id: undefined },
      { id: "AC-02", text: "Link stays stable after reload" },
    ],
  });
  if ("error" in result) {
    if (result.error === "stale") return err(409, "stale");
    return err(403, "FORBIDDEN");
  }
  return json(result, 201);
}
