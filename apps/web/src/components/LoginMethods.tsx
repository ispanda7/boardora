"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useT } from "@/lib/i18n";
import { workspaceApi } from "@/lib/api";
import { loginOptions, type AuthConfig } from "@/lib/auth-config";
import { apiFetch, ApiError } from "@/lib/client-fetch";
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
  const search = useSearchParams();
  const options = loginOptions(config);
  const ssoOn = options.includes("oidc");
  const showEmail = options.includes("email");
  const ssoError = search.get("sso");
  const [email, setEmail] = useState("owner@example.com");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [forgot, setForgot] = useState<"idle" | "busy" | "sent" | "need_email" | "rate" | "error">("idle");
  const [busy, setBusy] = useState(false);
  const [breakGlass, setBreakGlass] = useState(false);

  const banner =
    ssoError === "need_invite"
      ? t("ssoNeedInvite")
      : ssoError === "error"
        ? t("ssoLoginFailed")
        : error
          ? error
          : "";

  /** Always shows the same "if an account exists" message on success, so the form never reveals which emails are registered. */
  async function onForgot() {
    const em = email.trim();
    if (!em) {
      setForgot("need_email");
      return;
    }
    setForgot("busy");
    try {
      await apiFetch("/v1/auth/forgot-password", { method: "POST", body: JSON.stringify({ email: em }) });
      setForgot("sent");
    } catch (e) {
      setForgot(e instanceof ApiError && e.status === 429 ? "rate" : "error");
    }
  }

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
      setError(
        r.code === "RATE_LIMITED"
          ? t("loginRateLimited")
          : r.code === "SSO_REQUIRED"
            ? t("ssoRequiredLogin")
            : t("loginBadCreds"),
      );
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
            <p className="m-0 text-[22px] font-semibold text-white">{t("appName")}</p>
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
            <p className="mt-4 text-[40px] font-semibold leading-tight tracking-tight text-white">{t("loginValue")}</p>
            <p className="mt-3 max-w-[22ch] text-xl leading-relaxed text-[#D5E6FF]">{t("loginLead")}</p>
          </div>
          <p className="relative z-10 text-[#9AA6B8]">{t("loginByline")}</p>
        </>
      )}
    </aside>
  );

  const emailForm = (showEmail || breakGlass) && (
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
          <button type="button" className="font-semibold text-primary-text" onClick={() => setShowPw((v) => !v)}>
            {showPw ? t("hidePassword") : t("showPassword")}
          </button>
        </span>
      </label>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <label className="font-medium">
          <input type="checkbox" className="mr-2" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          {t("rememberMe")}
        </label>
        <button type="button" className="text-primary-text" disabled={forgot === "busy"} onClick={() => void onForgot()}>
          {t("forgotPassword")}
        </button>
      </div>
      <button type="submit" disabled={busy} className={`${btnPrimary} mt-5 w-full`}>
        {t("signIn")}
      </button>
    </>
  );

  return (
    <div className="grid min-h-dvh md:grid-cols-2">
      {brandPanel(false)}
      {brandPanel(true)}
      <main id="main" className="flex flex-col justify-center bg-bg px-5 py-10 md:px-12">
        <form className="mx-auto w-full max-w-[400px]" onSubmit={onSubmit} noValidate>
          <h1 className="text-xl font-semibold">{t("loginTitle", { name: name || t("appName") })}</h1>
          <p className="mt-1 text-muted">{t("loginHint")}</p>
          {banner ? (
            <div
              role="alert"
              className="mt-3 rounded-[10px] border border-[#F5B5B0] bg-[#FEECEC] px-4 py-3 text-[#7A1C15]"
            >
              {banner}
            </div>
          ) : null}
          {forgot === "sent" ? (
            <div role="status" className="mt-3 rounded-[10px] border border-[#C5DDFC] bg-surface-2 px-4 py-3">
              {t("forgotPasswordMsg")}
            </div>
          ) : forgot === "need_email" || forgot === "rate" || forgot === "error" ? (
            <div role="alert" className="mt-3 rounded-[10px] border border-[#F5B5B0] bg-[#FEECEC] px-4 py-3 text-[#7A1C15]">
              {forgot === "need_email" ? t("forgotEmailNeeded") : forgot === "rate" ? t("forgotRateLimited") : t("forgotFailed")}
            </div>
          ) : null}

          {ssoOn && (
            <div className={showEmail || breakGlass ? "mt-5" : "mt-5"}>
              <a
                className={`${btnPrimary} inline-flex w-full items-center justify-center no-underline`}
                href={`/api/v1/auth/oidc/start?workspace=${encodeURIComponent(workspaceId)}&next=${encodeURIComponent(`/workspaces/${workspaceId}`)}`}
              >
                {t("continueSso")}
              </a>
            </div>
          )}

          {ssoOn && (showEmail || breakGlass) && <p className="my-4 text-center text-muted">{t("orContinue")}</p>}

          {emailForm}

          {ssoOn && !showEmail && !breakGlass && (
            <p className="mt-4 text-center text-sm">
              <button type="button" className="font-semibold text-primary-text" onClick={() => setBreakGlass(true)}>
                {t("ownerBreakGlass")}
              </button>
            </p>
          )}
        </form>
      </main>
    </div>
  );
}
