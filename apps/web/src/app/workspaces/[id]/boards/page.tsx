import { BoardList } from "@/components/BoardList";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BoardList workspaceId={id} />;
}
