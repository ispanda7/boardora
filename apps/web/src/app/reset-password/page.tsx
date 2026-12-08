import { ResetPasswordForm } from "./ResetPasswordForm";

export const metadata = { title: "Reset password · Boardora" };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const sp = await searchParams;
  const token = Array.isArray(sp.token) ? sp.token[0] : sp.token;
  return <ResetPasswordForm token={token ?? ""} />;
}
