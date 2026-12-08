"use client";
import { useMemo, useState } from "react";
import { useT } from "@/lib/i18n";
import { workspaceApi } from "@/lib/api";
import { can } from "@/lib/permissions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorState } from "@/components/StatusUI";
import { SettingsLayout } from "./SettingsLayout";
import { useWorkspace } from "./useWorkspace";

/**
 * Settings → Danger zone. Transfer ownership is live (owner only).
 * Delete workspace remains coming-soon.
 */
export function DangerSettings({ id }: { id: string }) {
  const { t } = useT();
  const { ws, error, retry, reload } = useWorkspace(id);
  const settings = ws ? can(ws.my_role, "manage_settings") : false;
  const canTransfer = ws ? can(ws.my_role, "transfer_ownership") : false;
  const [email, setEmail] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  /** Joined members who are not owners yet: the people ownership can be handed to. */
  const members = useMemo(
    () => (ws?.members ?? []).filter((m) => m.joined_at && m.role !== "owner"),
    [ws],
  );

  async function doTransfer() {
    if (!email) return;
    setBusy(true);
    try {
      await workspaceApi.transferOwnership(id, email);
      setToast({ ok: true, text: t("memTransferred", { email }) });
      setEmail("");
      void reload();
    } catch {
      setToast({ ok: false, text: t("memTransferFailed") });
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }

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
        <p className="lead">{settings || canTransfer ? t("setDangerLead") : t("setOwnerOnly")}</p>
        {toast && (
          <p role="status" className={toast.ok ? "notice" : "drawer-alert"} style={{ marginBottom: 12 }}>
            {toast.text}
          </p>
        )}
        {canTransfer && (
          <section className="method-card" aria-labelledby="danger-transfer">
            <div className="top">
              <div>
                <strong id="danger-transfer">{t("setTransferTitle")}</strong>
                <div className="tiny muted">{t("setTransferBody")}</div>
              </div>
            </div>
            {members.length === 0 ? (
              <p className="tiny muted" style={{ margin: "8px 0 0" }}>
                {t("setTransferNone")}
              </p>
            ) : (
              <>
                <label className="lbl" htmlFor="transfer-email">
                  {t("setTransferPick")}
                </label>
                <select
                  id="transfer-email"
                  className="field"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={busy}
                >
                  <option value="">{t("setTransferChoose")}</option>
                  {members.map((m) => (
                    <option key={m.email} value={m.email}>
                      {m.email} ({t(`role_${m.role}` as const)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  style={{ marginTop: 10 }}
                  disabled={!email || busy}
                  onClick={() => setConfirm(true)}
                >
                  {t("memTransfer")}
                </button>
              </>
            )}
          </section>
        )}
        {settings && (
          <section className="method-card" aria-labelledby="danger-delete">
            <div className="top">
              <div>
                <strong id="danger-delete">{t("setDeleteTitle")}</strong>
                <div className="tiny muted">{t("setDeleteBody")}</div>
              </div>
              <span className="coming">{t("setComingSoon")}</span>
            </div>
            <button type="button" className="btn btn-danger btn-sm" disabled>
              {t("setDeleteTitle")}
            </button>
          </section>
        )}
      </>
    );
  })();

  return (
    <SettingsLayout workspaceId={id} active="danger" workspaceName={ws?.name} role={ws?.my_role}>
      {body}
      <ConfirmDialog
        open={confirm}
        title={t("memTransferTitle", { email })}
        body={t("memTransferBody", { email })}
        confirmLabel={t("memTransferConfirm")}
        onCancel={() => setConfirm(false)}
        onConfirm={() => void doTransfer()}
      />
    </SettingsLayout>
  );
}
