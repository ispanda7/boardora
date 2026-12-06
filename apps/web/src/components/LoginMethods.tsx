"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useT } from "@/lib/i18n";
import { workspaceApi } from "@/lib/api";
import { loginOptions, type AuthConfig } from "@/lib/auth-config";
import { btnGhost, btnPrimary, field } from "./ui";

/** Split-layout login matching design/mockups/01-login.html */
export function LoginMethods({
  name,
  config,
  workspaceId,
}: {
  name: string;
  config: AuthConfig;
  workspaceId: string;
}) {
  const { t } = useT();
  const router = useRouter();
  const options = loginOptions(config);
  const sso = options.filter((o) => o !== "email");
  const [email, setEmail] = useState("owner@example.com");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [forgotMsg, setForgotMsg] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!password) {
      setError(t("passwordRequired"));
      return;
    }
    setBusy(true);
    const r = await workspaceApi.login(email, password, { remember, workspace_id: workspaceId });
    setBusy(false);
    if (!r.ok) {
      setError(r.code === "RATE_LIMITED" ? t("loginRateLimited") : t("loginBadCreds"));
      return;
    }
    router.push("/workspaces");
  }

  const brandPanel = (compact: boolean) => (
    <aside
      className={
        compact
          ? "login-brand compact flex min-h-0 flex-row items-center gap-3 bg-[radial-gradient(1200px_600px_at_10%_10%,#16315C_0%,#0A0F1C_55%)] px-5 py-5 text-[#F2F5FA] md:hidden"
          : "relative hidden min-h-dvh flex-col justify-between overflow-hidden bg-[radial-gradient(1200px_600px_at_10%_10%,#16315C_0%,#0A0F1C_55%),linear-gradient(165deg,#0A0F1C_0%,#10223F_50%,#0A1630_100%)] p-12 text-[#F2F5FA] md:flex"
      }
    >
      {!compact && (
        <svg className="pointer-events-none absolute inset-0 opacity-70" viewBox="0 0 800 800" aria-hidden="true">
          <g fill="none" stroke="#7EB8FF" strokeWidth="1.2" opacity="0.45">
            <path d="M80 200 C 200 80, 320 320, 480 200 S 720 80, 760 240" />
            <path d="M40 420 C 180 500, 300 280, 520 460 S 760 520, 800 400" />
          </g>
          <g fill="#008CFF">
            <circle cx="180" cy="160" r="5" />
            <circle cx="420" cy="240" r="6" />
            <circle cx="620" cy="140" r="5" />
            <circle cx="260" cy="460" r="5" />
            <circle cx="540" cy="480" r="6" />
          </g>
          <rect x="560" y="300" width="90" height="58" rx="8" fill="#FFD23F" opacity="0.9" />
        </svg>
      )}
      {compact ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/boardora-mark.svg" alt="" width={36} height={36} />
          <div>
            <h1 className="m-0 text-[22px] font-semibold text-white">{t("appName")}</h1>
            <p className="m-0 mt-1 text-sm text-[#D5E6FF]">{t("loginValue")}</p>
          </div>
        </>
      ) : (
        <>
          <div className="relative z-10">
            <div className="flex items-center gap-2 font-semibold text-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/boardora-mark.svg" alt="" width={28} height={28} />
              {t("appName")}
            </div>
            <h1 className="mt-4 text-[40px] font-semibold leading-tight tracking-tight text-white">{t("loginValue")}</h1>
            <p className="mt-3 max-w-[22ch] text-xl leading-relaxed text-[#D5E6FF]">{t("loginLead")}</p>
          </div>
          <p className="relative z-10 text-[#9AA6B8]">{t("loginByline")}</p>
        </>
      )}
    </aside>
  );

  return (
    <div className="grid min-h-dvh md:grid-cols-2">
      {brandPanel(false)}
      {brandPanel(true)}
      <div className="flex flex-col justify-center bg-white px-5 py-10 md:px-12">
        <form id="main" className="mx-auto w-full max-w-[400px]" onSubmit={onSubmit} noValidate>
          <h2 className="text-xl font-semibold">{t("loginTitle", { name: name || t("appName") })}</h2>
          <p className="mt-1 text-muted">{t("loginHint")}</p>
          {error ? (
            <div role="alert" className="mt-3 rounded-[10px] border border-[#F5B5B0] bg-[#FEECEC] px-4 py-3 text-[#7A1C15]">
              {error}
            </div>
          ) : null}
          {forgotMsg ? (
            <div role="status" className="mt-3 rounded-[10px] border border-[#C5DDFC] bg-surface-2 px-4 py-3">
              {t("forgotPasswordMsg")}
            </div>
          ) : null}
          {options.includes("email") && (
            <>
              <label className="mt-3 block font-semibold">
                {t("emailLabel")}
                <input
                  className={`${field} mt-1 font-normal`}
                  type="email"
                  autoComplete="username"
                  value={email}
                  aria-invalid={!!error || undefined}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label className="mt-3 block font-semibold">
                {t("passwordLabel")}
                <input
                  className={`${field} mt-1 font-normal`}
                  type={showPw ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  aria-invalid={!!error || undefined}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <span className="mt-1 block text-sm font-normal text-muted">
                  <button
                    type="button"
                    className="font-semibold text-primary-text"
                    onClick={() => setShowPw((v) => !v)}
                  >
                    {showPw ? t("hidePassword") : t("showPassword")}
                  </button>
                </span>
              </label>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <label className="font-medium">
                  <input type="checkbox" className="mr-2" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                  {t("rememberMe")}
                </label>
                <button type="button" className="text-primary-text" onClick={() => setForgotMsg(true)}>
                  {t("forgotPassword")}
                </button>
              </div>
              <button type="submit" disabled={busy} className={`${btnPrimary} mt-5 w-full`}>
                {t("signIn")}
              </button>
            </>
          )}
          {sso.length > 0 && (
            <>
              <p className="my-4 text-center text-muted">{t("orContinue")}</p>
              <ul className="space-y-2">
                {sso.map((o) => (
                  <li key={o}>
                    <button type="button" className={`${btnGhost} w-full`}>
                      {t("loginVia", { method: t(`m_${o}` as const) })}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
