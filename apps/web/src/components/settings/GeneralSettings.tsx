"use client";
import { useEffect, useId, useState, type FormEvent } from "react";
import { useT } from "@/lib/i18n";
import { workspaceApi } from "@/lib/api";
import { can } from "@/lib/permissions";
import { NAME_MAX, NAME_MIN } from "@/lib/workspace";
import { ErrorState } from "@/components/StatusUI";
import { SettingsLayout } from "./SettingsLayout";
import { useWorkspace } from "./useWorkspace";

/** Settings → General. Rename goes through POST /v1/workspaces/:id/rename (owners only). */
export function GeneralSettings({ id }: { id: string }) {
  const { t } = useT();
  const fid = useId();
  const { ws, error, retry, reload } = useWorkspace(id);
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<"NAME_LENGTH" | "NAME_TAKEN" | "ERROR" | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const savedName = ws?.name;
  const manage = ws ? can(ws.my_role, "manage_members") : false;

  useEffect(() => {
    if (savedName !== undefined) setName(savedName);
  }, [savedName]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    setSaved(false);
    if (n.length < NAME_MIN || n.length > NAME_MAX) return setProblem("NAME_LENGTH");
    if (n === savedName) return;
    setBusy(true);
    setProblem(null);
    try {
      const r = await workspaceApi.rename(id, n);
      if (r.ok) {
        setSaved(true);
        await reload();
      } else setProblem(r.problem);
    } catch {
      setProblem("ERROR");
    } finally {
      setBusy(false);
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
        <h1>{t("setGeneral")}</h1>
        <p className="lead">{t("setGeneralLead", { name: ws.name })}</p>
        <form className="panel panel-pad" style={{ maxWidth: 520 }} onSubmit={submit} noValidate>
          <label className="lbl" htmlFor={`${fid}-n`}>
            {t("nameLabel")}
          </label>
          <input
            id={`${fid}-n`}
            className="field"
            value={name}
            readOnly={!manage}
            maxLength={NAME_MAX + 20}
            aria-invalid={problem ? true : undefined}
            aria-describedby={`${fid}-h ${fid}-s`}
            onChange={(e) => {
              setName(e.target.value);
              setProblem(null);
              setSaved(false);
            }}
          />
          <p id={`${fid}-h`} className="help">
            {manage ? t("nameHelp") : t("setOwnerOnly")}
          </p>
          <p id={`${fid}-s`} role="status" className={problem ? "field-err" : "tiny hint-ok"} style={{ minHeight: 18, margin: "0 0 8px" }}>
            {problem ? (problem === "ERROR" ? t("memActionFailed") : t(problem)) : saved ? t("setRenamed") : ""}
          </p>
          {manage && (
            <button type="submit" className="btn btn-primary" disabled={busy || name.trim() === savedName}>
              {t("setRename")}
            </button>
          )}
        </form>
      </>
    );
  })();

  return (
    <SettingsLayout workspaceId={id} active="general" workspaceName={ws?.name} role={ws?.my_role}>
      {body}
    </SettingsLayout>
  );
}
