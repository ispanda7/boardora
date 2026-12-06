import { MembersPage } from "@/components/members/MembersPage";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MembersPage workspaceId={id} />;
}
