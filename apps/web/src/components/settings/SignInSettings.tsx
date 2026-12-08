"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { useT } from "@/lib/i18n";
import { workspaceApi, type SessionInfo } from "@/lib/api";
import { canRequireSso, enableBlock, type AuthConfig } from "@/lib/auth-config";
import { can } from "@/lib/permissions";
import { ErrorState } from "@/components/StatusUI";
import { SettingsLayout } from "./SettingsLayout";
import { useWorkspace } from "./useWorkspace";

type Result = "" | "testing" | "ok" | "fail" | "error" | "needTest";

function formatWhen(iso: string, lang: string): string {
  try {
    return new Intl.DateTimeFormat(lang === "th" ? "th-TH" : "en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function agentLabel(ua: string | null): string {
  if (!ua) return "Unknown";
  if (/Edg\//i.test(ua)) return "Edge";
  if (/Chrome\//i.test(ua)) return "Chrome";
  if (/Firefox\//i.test(ua)) return "Firefox";
  if (/Safari\//i.test(ua)) return "Safari";
  return "Browser";
}

/**
 * Settings → Sign-in methods (v2): email card, real SSO/OIDC card, active sessions, Require SSO.
 */
export function SignInSettings({ id }: { id: string }) {
  const { t, lang } = useT();
  const { ws, error, retry } = useWorkspace(id);
  const oidcId = useId();
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [configError, setConfigError] = useState(false);
  const [result, setResult] = useState<Result>("");
  const [sessions, setSessions] = useState<SessionInfo[] | null>(null);
  const manage = ws ? can(ws.my_role, "manage_members") : false;
  const canEditSecrets = ws ? can(ws.my_role, "manage_settings") : false;

  const loadConfig = useCallback(() => {
    setConfigError(false);
    workspaceApi
      .getAuthConfig(id)
      .then(setConfig)
      .catch(() => setConfigError(true));
  }, [id]);

  const loadSessions = useCallback(() => {
    workspaceApi
      .listSessions()
      .then(setSessions)
      .catch(() => setSessions([]));
  }, []);

  useEffect(() => {
    if (manage) loadConfig();
  }, [manage, loadConfig]);
  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  async function testOidc() {
    setResult("testing");
    try {
      // Persist env client id into the workspace row, then run discovery + JWKS.
      await workspaceApi.saveMethod(id, "oidc", { client_id: config?.methods.oidc.client_id || "" });
      const r = await workspaceApi.testMethod(id, "oidc");
      setResult(r.ok ? "ok" : "fail");
      onConfig(await workspaceApi.getAuthConfig(id));
    } catch {
      setResult("error");
    }
  }

  function onConfig(c: AuthConfig) {
    setConfig(c);
  }

  async function toggleOidc() {
    if (!config) return;
    try {
      const r = await workspaceApi.setEnabled(id, "oidc", !config.methods.oidc.enabled);
      if ("error" in r) return setResult("needTest");
      onConfig(r);
    } catch {
      setResult("error");
    }
  }

  async function revoke(sessionId: string) {
    try {
      await workspaceApi.revokeSession(sessionId);
      loadSessions();
    } catch {
      /* ignore */
    }
  }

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

    const oidc = config.methods.oidc;
    const block = enableBlock(oidc);
    const hint =
      result === "testing"
        ? t("testing")
        : result === "ok"
          ? t("testOk")
          : result === "fail"
            ? t("testFail")
            : result === "error"
              ? t("memActionFailed")
              : result === "needTest" || (block === "NOT_TESTED" && !oidc.enabled)
                ? t("needTest")
                : block === "NOT_CONFIGURED" && !oidc.enabled
                  ? t("needSave")
                  : "";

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
            <span className={config.sso_required ? "chip chip-muted" : "chip chip-ok"}>
              {config.sso_required ? t("off") : t("on")}
            </span>
          </div>
          <p className="tiny muted" style={{ margin: "0 0 4px" }}>
            {t("emailMethodHelp")}
          </p>
        </section>

        {!canEditSecrets && (
          <p className="lead" style={{ marginTop: 0 }}>
            {t("setSignInReadOnly")}
          </p>
        )}

        <section className="method-card" aria-labelledby={`${oidcId}-h`}>
          <div className="top">
            <div>
              <strong id={`${oidcId}-h`}>{t("m_oidc")}</strong>
              <div className="tiny muted">{t("oidcSub")}</div>
            </div>
            <div className="row">
              <span className={oidc.tested ? "chip chip-ok" : "chip chip-muted"}>
                {oidc.tested ? t("setTested") : t("setNotTested")}
              </span>
              <span className="tiny" style={{ fontWeight: 600 }} aria-hidden="true">
                {oidc.enabled ? t("on") : t("off")}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={oidc.enabled}
                aria-label={`${t("enabledLabel")}: ${t("m_oidc")}`}
                aria-describedby={`${oidcId}-hint`}
                className={oidc.enabled ? "toggle" : "toggle off"}
                style={!oidc.enabled && block ? { opacity: 0.6 } : undefined}
                disabled={!canEditSecrets}
                onClick={() => void toggleOidc()}
              />
            </div>
          </div>

          <label className="lbl" htmlFor={`${oidcId}-iss`}>
            {t("issuer")}
          </label>
          <input
            id={`${oidcId}-iss`}
            className="field font-mono"
            style={{ fontSize: 13 }}
            value={oidc.issuer || ""}
            readOnly
            aria-readonly="true"
          />
          <label className="lbl" htmlFor={`${oidcId}-c`} style={{ marginTop: 10 }}>
            {t("clientId")}
          </label>
          <input
            id={`${oidcId}-c`}
            className="field font-mono"
            style={{ fontSize: 13 }}
            value={oidc.client_id}
            readOnly
            aria-readonly="true"
          />
          <p className="help">{t("oidcSecretNote")}</p>
          <div className="row">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={!canEditSecrets || !oidc.client_id || !oidc.has_secret || result === "testing"}
              onClick={() => void testOidc()}
            >
              {t("testMethod")}
            </button>
          </div>
          <p
            id={`${oidcId}-hint`}
            role="status"
            className={result === "fail" || result === "error" ? "tiny hint-err" : result === "ok" ? "tiny hint-ok" : "tiny muted"}
            style={{ minHeight: 18, margin: "8px 0 0" }}
          >
            {hint}
          </p>
        </section>

        <div className="toggle-row">
          <div>
            <strong id="sso-l" style={{ fontSize: 13 }}>
              {t("ssoRequired")}
            </strong>
            <div id="sso-h" className="tiny muted">
              {config.sso_required ? t("ssoHelpOwner") : t("fallbackNote")}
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
              disabled={!canEditSecrets || (!canRequireSso(config) && !config.sso_required)}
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

        <section className="panel panel-pad" style={{ marginTop: 8 }} aria-labelledby="sess-h">
          <h2 id="sess-h" style={{ margin: "0 0 8px", fontSize: 15 }}>
            {t("sessTitle")}
          </h2>
          <p className="tiny muted" style={{ margin: "0 0 8px" }}>
            {t("sessLead")}
          </p>
          <ul className="session-list">
            {(sessions || []).map((s) => (
              <li key={s.id}>
                <div>
                  <strong>
                    {agentLabel(s.user_agent)}
                    {s.auth_via === "oidc" ? ` · ${t("sessSso")}` : ""}
                    {!s.user_agent ? ` · ${t("sessUnknown")}` : ""}
                  </strong>
                  <div className="tiny muted">
                    {s.current ? t("sessCurrent") : t("sessLastActive", { when: formatWhen(s.last_seen_at, lang) })}
                  </div>
                </div>
                {s.current ? (
                  <span className="chip chip-ok">{t("sessThisDevice")}</span>
                ) : (
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => void revoke(s.id)}>
                    {t("sessRevoke")}
                  </button>
                )}
              </li>
            ))}
            {sessions && sessions.length === 0 && (
              <li>
                <div className="tiny muted">{t("sessEmpty")}</div>
              </li>
            )}
          </ul>
        </section>
      </>
    );
  })();

  return (
    <SettingsLayout workspaceId={id} active="sign-in" workspaceName={ws?.name} role={ws?.my_role}>
      {body}
    </SettingsLayout>
  );
}
