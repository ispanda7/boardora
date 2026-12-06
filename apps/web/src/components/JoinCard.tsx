"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";
import { workspaceApi, type InviteInfo } from "@/lib/api";
import { DEMO } from "@/lib/seed-ids";
import { ErrorState, LoadingState } from "./StatusUI";
import { btnGhost, btnPrimary } from "./ui";

export function JoinCard({ token }: { token: string }) {
  const { t } = useT();
  const [info, setInfo] = useState<InviteInfo | null | undefined>(undefined);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    workspaceApi
      .inviteInfo(token)
      .then(setInfo)
      .catch(() => setError(true));
  }, [token]);

  if (error) return <ErrorState onRetry={() => location.reload()} />;
  if (info === undefined) return <LoadingState label={t("loadingGeneric")} />;

  const box = "mx-auto max-w-md rounded-lg border border-line bg-surface p-6 shadow-card";
  if (info === null)
    return (
      <div className={box} role="alert">
        <p>{t("joinInvalid")}</p>
      </div>
    );
  const expired = !info.joined && Date.parse(info.expires_at) <= Date.now();
  if (expired)
    return (
      <div className={box} role="alert">
        <p>{t("joinExpired", { inviter: info.inviter })}</p>
      </div>
    );
  if (done || info.joined)
    return (
      <div className={box}>
        <p role="status">{t("joinDone", { name: info.workspace_name })}</p>
        <Link href="/workspaces" className={`${btnPrimary} mt-4`}>
          {t("back")}
        </Link>
      </div>
    );
  return (
    <div className={box}>
      <h1 className="text-2xl font-semibold">{t("joinTitle", { name: info.workspace_name })}</h1>
      <p className="mt-2 text-muted">
        {t("joinBy", { inviter: info.inviter, role: t(`role_${info.role}` as const) })}
      </p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          className={btnPrimary}
          onClick={async () => {
            const me = await workspaceApi.me();
            if (!me) {
              location.href = `/login/${DEMO.wsDesign}`;
              return;
            }
            if (await workspaceApi.accept(token)) setDone(true);
          }}
        >
          {t("joinConfirm")}
        </button>
        <Link href="/workspaces" className={btnGhost}>
          {t("joinDecline")}
        </Link>
      </div>
    </div>
  );
}
