"use client";
import { useT, type Key } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { ErrorState } from "@/components/StatusUI";
import { SettingsLayout } from "./SettingsLayout";
import { useWorkspace } from "./useWorkspace";

/**
 * Settings → Danger zone. A stub: delete and transfer have no server support yet, so both actions
 * are shown as unavailable instead of pretending to work.
 */
export function DangerSettings({ id }: { id: string }) {
  const { t } = useT();
  const { ws, error, retry } = useWorkspace(id);
  const manage = ws ? can(ws.my_role, "manage_members") : false;

  const items: { title: Key; body: Key; action: Key }[] = [
    { title: "setTransferTitle", body: "setTransferBody", action: "setTransferTitle" },
    { title: "setDeleteTitle", body: "setDeleteBody", action: "setDeleteTitle" },
  ];

  const body = (() => {
    if (error && ws === undefined) return <ErrorState onRetry={retry} />;
    if (ws === null) return <ErrorState title={t("errorTitle")} body={t("joinInvalid")} />;
    if (ws === undefined) {
      return (
        <div aria-busy="true" aria-live="polite">
          <p className="sr-only">{t("loadingWorkspace")}</p>
          <div className="skel skel-block" style={{ width: "30%", height: 28 }} />
          <div className="skel skel-card" style={{ marginTop: 16, height: 140 }} />
        </div>
      );
    }
    return (
      <>
        <h1>{t("setDanger")}</h1>
        <p className="lead">{manage ? t("setDangerLead") : t("setOwnerOnly")}</p>
        {manage &&
          items.map((i) => (
            <section key={i.title} className="method-card" aria-labelledby={`danger-${i.title}`}>
              <div className="top">
                <div>
                  <strong id={`danger-${i.title}`}>{t(i.title)}</strong>
                  <div className="tiny muted">{t(i.body)}</div>
                </div>
                <span className="coming">{t("setComingSoon")}</span>
              </div>
              <button type="button" className="btn btn-danger btn-sm" disabled>
                {t(i.action)}
              </button>
            </section>
          ))}
      </>
    );
  })();

  return (
    <SettingsLayout workspaceId={id} active="danger" workspaceName={ws?.name} role={ws?.my_role}>
      {body}
    </SettingsLayout>
  );
}
