"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { useT } from "@/lib/i18n";
import { workspaceApi } from "@/lib/api";
import { canRequireSso, enableBlock, METHODS, type AuthConfig, type AuthMethod } from "@/lib/auth-config";
import { can } from "@/lib/permissions";
import { LoginMethods } from "./LoginMethods";
import { LoadingState } from "./StatusUI";
import { WorkspaceSubnav } from "./WorkspaceSubnav";
import { btnGhost, btnPrimary, field } from "./ui";


function MethodCard({ wsId, method, config, onChange }: { wsId: string; method: AuthMethod; config: AuthConfig; onChange: (c: AuthConfig) => void }) {
  const { t } = useT();
  const id = useId();
  const m = config.methods[method];
  const [clientId, setClientId] = useState(m.client_id);
  const [secret, setSecret] = useState("");
  const [result, setResult] = useState<"" | "testing" | "ok" | "fail" | "saved" | "needTest">("");
  const dirty = clientId.trim() !== m.client_id || secret !== "";
  const block = enableBlock(m);

  async function save() {
    onChange(await workspaceApi.saveMethod(wsId, method, { client_id: clientId, secret: secret || undefined }));
    setSecret("");
    setResult("saved");
  }
  async function test() {
    setResult("testing");
    const r = await workspaceApi.testMethod(wsId, method);
    setResult(r.ok ? "ok" : "fail");
    onChange(await workspaceApi.getAuthConfig(wsId));
  }
  async function toggle() {
    const r = await workspaceApi.setEnabled(wsId, method, !m.enabled);
    if ("error" in r) return setResult("needTest");
    onChange(r);
  }
  const hint = result === "testing" ? t("testing") : result === "ok" ? t("testOk") : result === "fail" ? t("testFail")
    : result === "saved" ? t("authSaved") : result === "needTest" || (block === "NOT_TESTED" && !m.enabled) ? t("needTest")
    : block === "NOT_CONFIGURED" && !m.enabled ? t("needSave") : "";

  return (
    <li className="rounded-lg border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold">{t(`m_${method}` as const)}</h3>
        <button
          type="button" role="switch" aria-checked={m.enabled} aria-label={`${t("enabledLabel")}: ${t(`m_${method}` as const)}`}
          aria-describedby={`${id}-hint`} onClick={toggle}
          className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border px-4 text-sm font-semibold ${m.enabled ? "border-success bg-success/10 text-success" : "border-line-strong text-muted"} ${!m.enabled && block ? "opacity-60" : ""}`}
        >
          {m.enabled ? t("on") : t("off")}
        </button>
      </div>
      <label htmlFor={`${id}-c`} className="mt-3 block font-medium">{t("clientId")}</label>
      <input id={`${id}-c`} value={clientId} onChange={(e) => { setClientId(e.target.value); setResult(""); }} autoComplete="off" className={`${field} mt-1 font-mono text-sm`} />
      <label htmlFor={`${id}-s`} className="mt-3 block font-medium">{t("secret")}</label>
      <input id={`${id}-s`} type="password" value={secret} onChange={(e) => { setSecret(e.target.value); setResult(""); }} autoComplete="new-password"
        aria-describedby={`${id}-sh`} placeholder={m.has_secret ? "••••••••" : ""} className={`${field} mt-1 font-mono text-sm`} />
      <p id={`${id}-sh`} className="mt-1 text-sm text-muted">{m.has_secret ? t("secretStored") : t("secretHelp")}</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <button type="button" className={btnPrimary} disabled={!dirty || !clientId.trim()} onClick={save}>{t("saveMethod")}</button>
        <button type="button" className={btnGhost} disabled={dirty || !m.client_id || !m.has_secret || result === "testing"} onClick={test}>{t("testMethod")}</button>
      </div>
      <p id={`${id}-hint`} role="status" className={`mt-2 min-h-5 text-sm ${result === "fail" ? "text-danger" : result === "ok" ? "text-success" : "text-muted"}`}>{hint}</p>
    </li>
  );
}

export function AuthConfigForm({ id }: { id: string }) {
  const { t } = useT();
  const [name, setName] = useState("");
  const [role, setRole] = useState<Parameters<typeof can>[0] | null>(null);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const reload = useCallback(async () => {
    const w = await workspaceApi.get(id);
    if (w) { setName(w.name); setRole(w.my_role); }
    setConfig(await workspaceApi.getAuthConfig(id));
  }, [id]);
  useEffect(() => { reload(); }, [reload]);
  if (!config || !role) return <LoadingState label={t("loadingGeneric")} />;
  if (!can(role, "manage_members")) return <Link href={`/workspaces/${id}`} className={btnGhost}>{t("back")}</Link>;

  return (
    <div>
      <Link href={`/workspaces/${id}`} className="inline-flex min-h-11 items-center text-primary-text underline">{name}</Link>
      <WorkspaceSubnav workspaceId={id} />
      <h1 className="mt-2 text-2xl font-semibold">{t("authTitle")}</h1>
      <p className="mt-1 text-muted">{t("authHint", { name })}</p>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div>
          <ul className="space-y-4">
            {METHODS.map((m) => <MethodCard key={m} wsId={id} method={m} config={config} onChange={setConfig} />)}
          </ul>
          <div className="mt-4 flex items-start gap-3 rounded-lg border border-line bg-surface p-4">
            <button type="button" role="switch" aria-checked={config.sso_required} aria-labelledby="sso-l" aria-describedby="sso-h"
              disabled={!canRequireSso(config) && !config.sso_required}
              onClick={async () => setConfig(await workspaceApi.setSsoRequired(id, !config.sso_required))}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border px-4 text-sm font-semibold disabled:opacity-50 ${config.sso_required ? "border-success bg-success/10 text-success" : "border-line-strong text-muted"}`}>
              {config.sso_required ? t("on") : t("off")}
            </button>
            <div><p id="sso-l" className="font-medium">{t("ssoRequired")}</p><p id="sso-h" className="text-sm text-muted">{config.sso_required ? t("ssoHelp") : t("fallbackNote")}</p></div>
          </div>
        </div>
        <aside aria-label={t("preview")}>
          <p className="mb-2 text-sm font-medium text-muted">{t("preview")}</p>
          <LoginMethods name={name} config={config} workspaceId={id} />
        </aside>
      </div>
    </div>
  );
}
