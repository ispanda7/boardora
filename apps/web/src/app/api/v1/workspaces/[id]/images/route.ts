import { err, json } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { uploadImage } from "@/lib/server/docs";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");
  const { id } = await ctx.params;
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return err(400, "BAD_REQUEST");
  const result = await uploadImage(user, id, file);
  if ("problem" in result) return json(result, 400);
  return json(result, 201);
}
