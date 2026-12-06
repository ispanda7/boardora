"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { useT } from "@/lib/i18n";
import { workspaceApi } from "@/lib/api";
import { canRequireSso, enableBlock, METHODS, type AuthConfig, type AuthMethod } from "@/lib/auth-config";
import { can } from "@/lib/permissions";
import { ErrorState } from "@/components/StatusUI";
import { SettingsLayout } from "./SettingsLayout";
import { useWorkspace } from "./useWorkspace";

type Result = "" | "testing" | "ok" | "fail" | "saved" | "needTest" | "error";

/**
 * One sign-in method. Same rules as the old AuthConfigForm: editing the saved config clears its
 * "tested" mark, and a method can only be switched on after a passing test (turning off is always allowed).
 */
function MethodCard({
  wsId,
  method,
  config,
  onChange,
}: {
  wsId: string;
  method: AuthMethod;
  config: AuthConfig;
  onChange: (c: AuthConfig) => void;
}) {
  const { t } = useT();
  const id = useId();
  const m = config.methods[method];
  const [clientId, setClientId] = useState(m.client_id);
  const [secret, setSecret] = useState("");
  const [result, setResult] = useState<Result>("");
  const dirty = clientId.trim() !== m.client_id || secret !== "";
  const block = enableBlock(m);
  const name = t(`m_${method}` as const);

  async function save() {
    try {
      onChange(await workspaceApi.saveMethod(wsId, method, { client_id: clientId, secret: secret || undefined }));
      setSecret("");
      setResult("saved");
    } catch {
      setResult("error");
    }
  }
  async function test() {
    setResult("testing");
    try {
      const r = await workspaceApi.testMethod(wsId, method);
      setResult(r.ok ? "ok" : "fail");
      onChange(await workspaceApi.getAuthConfig(wsId));
    } catch {
      setResult("error");
    }
  }
  async function toggle() {
    try {
      const r = await workspaceApi.setEnabled(wsId, method, !m.enabled);
      if ("error" in r) return setResult("needTest");
      onChange(r);
    } catch {
      setResult("error");
    }
  }

  const hint =
    result === "testing" ? t("testing")
    : result === "ok" ? t("testOk")
    : result === "fail" ? t("testFail")
    : result === "saved" ? t("authSaved")
    : result === "error" ? t("memActionFailed")
    : result === "needTest" || (block === "NOT_TESTED" && !m.enabled) ? t("needTest")
    : block === "NOT_CONFIGURED" && !m.enabled ? t("needSave")
    : "";
  const bad = result === "fail" || result === "error";

  return (
    <section className="method-card" aria-labelledby={`${id}-h`}>
      <div className="top">
        <strong id={`${id}-h`}>{name}</strong>
        <div className="row">
          {m.has_secret && (
            <span className={m.tested ? "chip chip-ok" : "chip chip-muted"}>{m.tested ? t("setTested") : t("setNotTested")}</span>
          )}
          <span className="tiny" style={{ fontWeight: 600 }} aria-hidden="true">
            {m.enabled ? t("on") : t("off")}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={m.enabled}
            aria-label={`${t("enabledLabel")}: ${name}`}
            aria-describedby={`${id}-hint`}
            className={m.enabled ? "toggle" : "toggle off"}
            style={!m.enabled && block ? { opacity: 0.6 } : undefined}
            onClick={toggle}
          />
        </div>
      </div>

      <label className="lbl" htmlFor={`${id}-c`}>
        {t("clientId")}
      </label>
      <input
        id={`${id}-c`}
        className="field font-mono"
        style={{ fontSize: 13 }}
        value={clientId}
        autoComplete="off"
        onChange={(e) => {
          setClientId(e.target.value);
          setResult("");
        }}
      />
      <label className="lbl" htmlFor={`${id}-s`} style={{ marginTop: 10 }}>
        {t("secret")}
      </label>
      <input
        id={`${id}-s`}
        type="password"
        className="field font-mono"
        style={{ fontSize: 13 }}
        value={secret}
        autoComplete="new-password"
        aria-describedby={`${id}-sh`}
        placeholder={m.has_secret ? "••••••••" : ""}
        onChange={(e) => {
          setSecret(e.target.value);
          setResult("");
        }}
      />
      <p id={`${id}-sh`} className="help">
        {m.has_secret ? t("secretStored") : t("secretHelp")}
      </p>
      <div className="row">
        <button type="button" className="btn btn-primary btn-sm" disabled={!dirty || !clientId.trim()} onClick={save}>
          {t("saveMethod")}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={dirty || !m.client_id || !m.has_secret || result === "testing"}
          onClick={test}
        >
          {t("testMethod")}
        </button>
      </div>
      <p id={`${id}-hint`} role="status" className={bad ? "tiny hint-err" : result === "ok" ? "tiny hint-ok" : "tiny muted"} style={{ minHeight: 18, margin: "8px 0 0" }}>
        {hint}
      </p>
    </section>
  );
}

/** Settings → Sign-in methods. Owners only; everyone else gets a short notice. */
export function SignInSettings({ id }: { id: string }) {
  const { t } = useT();
  const { ws, error, retry } = useWorkspace(id);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [configError, setConfigError] = useState(false);
  const manage = ws ? can(ws.my_role, "manage_members") : false;

  const loadConfig = useCallback(() => {
    setConfigError(false);
    workspaceApi
      .getAuthConfig(id)
      .then(setConfig)
      .catch(() => setConfigError(true));
  }, [id]);
  useEffect(() => {
    if (manage) loadConfig();
  }, [manage, loadConfig]);

  const body = (() => {
    if ((error && ws === undefined) || configError) return <ErrorState onRetry={configError ? loadConfig : retry} />;
    if (ws === null) return <ErrorState title={t("errorTitle")} body={t("joinInvalid")} />;
    if (ws === undefined || (manage && !config)) {
      return (
        <div aria-busy="true" aria-live="polite">
          <p className="sr-only">{t("loadingGeneric")}</p>
          <div className="skel skel-block" style={{ width: "30%", height: 28 }} />
          <div className="skel skel-card" style={{ marginTop: 16 }} />
        </div>
      );
    }
    if (!manage || !config) {
      return (
        <>
          <h1>{t("authTitle")}</h1>
          <p className="lead">{t("setNoAccess")}</p>
          <Link href={`/workspaces/${id}`} className="btn btn-ghost">
            {t("wsHome")}
          </Link>
        </>
      );
    }

    return (
      <>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
          <div>
            <h1>{t("authTitle")}</h1>
            <p className="lead">{t("setSignInLead")}</p>
          </div>
          <a className="btn btn-ghost btn-sm" href={`/login/${id}`} target="_blank" rel="noreferrer">
            {t("setOpenLogin")}
          </a>
        </div>

        <section className="method-card" aria-labelledby="signin-email-h">
          <div className="top">
            <div>
              <strong id="signin-email-h">{t("m_email")}</strong>
              <div className="tiny muted">{config.sso_required ? t("ssoHelp") : t("fallbackNote")}</div>
            </div>
            <span className={config.sso_required ? "chip chip-muted" : "chip chip-ok"}>{config.sso_required ? t("off") : t("on")}</span>
          </div>
        </section>

        {METHODS.map((m) => (
          <MethodCard key={m} wsId={id} method={m} config={config} onChange={setConfig} />
        ))}

        <div className="toggle-row">
          <div>
            <strong id="sso-l" style={{ fontSize: 13 }}>
              {t("ssoRequired")}
            </strong>
            <div id="sso-h" className="tiny muted">
              {config.sso_required ? t("ssoHelp") : t("fallbackNote")}
            </div>
          </div>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <span className="tiny" style={{ fontWeight: 600 }} aria-hidden="true">
              {config.sso_required ? t("on") : t("off")}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={config.sso_required}
              aria-labelledby="sso-l"
              aria-describedby="sso-h"
              className={config.sso_required ? "toggle" : "toggle off"}
              disabled={!canRequireSso(config) && !config.sso_required}
              onClick={async () => {
                try {
                  setConfig(await workspaceApi.setSsoRequired(id, !config.sso_required));
                } catch {
                  setConfigError(true);
                }
              }}
            />
          </div>
        </div>
      </>
    );
  })();

  return (
    <SettingsLayout workspaceId={id} active="sign-in" workspaceName={ws?.name} role={ws?.my_role}>
      {body}
    </SettingsLayout>
  );
}
