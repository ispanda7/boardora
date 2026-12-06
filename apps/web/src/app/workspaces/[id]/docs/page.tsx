import { DocList } from "@/components/DocList";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DocList workspaceId={id} />;
}
