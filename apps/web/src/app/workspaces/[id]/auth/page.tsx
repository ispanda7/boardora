import { redirect } from "next/navigation";

/** Old URL. Sign-in methods now live under Settings. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/workspaces/${id}/settings/sign-in`);
}
