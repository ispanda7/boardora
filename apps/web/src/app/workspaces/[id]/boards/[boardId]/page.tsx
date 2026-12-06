import { BoardEditor } from "@/components/BoardEditor";
export default async function Page({ params }: { params: Promise<{ id: string; boardId: string }> }) {
  const { id, boardId } = await params;
  return <BoardEditor workspaceId={id} boardId={boardId} />;
}
