"use client";
import Link from "next/link";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { btnPrimary, field } from "@/components/ui";
import { useT } from "@/lib/i18n";

type Status = "idle" | "busy" | "done" | "invalid" | "weak" | "error";

/** Bare page (Shell skips app chrome for /reset-password): brand mark, one card, language button from Shell. */
function Frame({ children }: { children: ReactNode }) {
  const { t } = useT();
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-16">
      <div className="mb-6 flex items-center gap-2 font-semibold">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/boardora-mark.svg" alt="" width={28} height={28} />
        {t("appName")}
      </div>
      <section className="space-y-4 rounded-lg border border-line bg-surface p-5 sm:p-6">{children}</section>
    </main>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const { t } = useT();
  const uid = useId();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  const mismatch = confirm.length > 0 && confirm !== password;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setStatus("weak");
    if (password !== confirm) return;
    setStatus("busy");
    try {
      const res = await fetch("/v1/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ token, password }),
      });
      if (res.ok) return setStatus("done");
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setStatus(body.error === "WEAK_PASSWORD" ? "weak" : body.error === "INVALID_TOKEN" ? "invalid" : "error");
    } catch {
      setStatus("error");
    }
  }

  if (!token) {
    return (
      <Frame>
        <h1 className="text-xl font-semibold">{t("resetMissingTitle")}</h1>
        <p role="alert">{t("resetMissingBody")}</p>
      </Frame>
    );
  }

  if (status === "done") {
    return (
      <Frame>
        <h1 className="text-xl font-semibold">{t("resetDoneTitle")}</h1>
        <p role="status">{t("resetDoneBody")}</p>
        <Link href="/workspaces" className={btnPrimary}>
          {t("resetContinue")}
        </Link>
      </Frame>
    );
  }

  return (
    <Frame>
      <h1 className="text-xl font-semibold">{t("resetTitle")}</h1>
      <form onSubmit={submit} className="space-y-3" noValidate>
        <div className="space-y-1">
          <label htmlFor={`${uid}-p`} className="block text-sm font-semibold">
            {t("resetNewPw")}
          </label>
          <input
            id={`${uid}-p`}
            className={field}
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            aria-invalid={status === "weak" || undefined}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${uid}-c`} className="block text-sm font-semibold">
            {t("resetConfirmPw")}
          </label>
          <input
            id={`${uid}-c`}
            className={field}
            type="password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={mismatch || undefined}
          />
        </div>
        {mismatch && (
          <p role="alert" className="text-sm text-danger">
            {t("resetMismatch")}
          </p>
        )}
        {status === "weak" && (
          <p role="alert" className="text-sm text-danger">
            {t("resetWeak")}
          </p>
        )}
        {status === "invalid" && (
          <p role="alert" className="text-sm text-danger">
            {t("resetInvalid")}
          </p>
        )}
        {status === "error" && (
          <p role="alert" className="text-sm text-danger">
            {t("resetError")}
          </p>
        )}
        <button type="submit" className={`${btnPrimary} w-full`} disabled={status === "busy" || mismatch}>
          {t("resetSubmit")}
        </button>
      </form>
    </Frame>
  );
}
