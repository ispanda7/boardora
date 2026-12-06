import { GeneralSettings } from "@/components/settings/GeneralSettings";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GeneralSettings id={id} />;
}
