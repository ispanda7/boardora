import { DangerSettings } from "@/components/settings/DangerSettings";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DangerSettings id={id} />;
}
