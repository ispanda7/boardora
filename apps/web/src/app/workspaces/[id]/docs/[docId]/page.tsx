import { Suspense } from "react";
import { DocEditor } from "@/components/DocEditor";

export default async function Page({ params }: { params: Promise<{ id: string; docId: string }> }) {
  const { id, docId } = await params;
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <DocEditor workspaceId={id} docId={docId} />
    </Suspense>
  );
}
