import { SignInSettings } from "@/components/settings/SignInSettings";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SignInSettings id={id} />;
}
