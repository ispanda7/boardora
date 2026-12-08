"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { useT } from "@/lib/i18n";
import { workspaceApi } from "@/lib/api";
import { apiFetch, ApiError } from "@/lib/client-fetch";
import { useTheme } from "@/lib/theme";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useFormatRelative } from "@/components/RelativeTime";
import { AppShell } from "@/components/shell/AppShell";

type Pat = { id: string; name: string; prefix: string; created_at: string; last_used_at: string | null };
type NewPat = { id: string; name: string; prefix: string; token: string };

function AppearanceSection() {
  const { t } = useT();
  const { theme, setTheme } = useTheme();
  const hid = useId();
  return (
    <section className="panel panel-pad account-section" aria-labelledby={`${hid}-h`}>
      <h2 id={`${hid}-h`}>{t("accountThemeTitle")}</h2>
      <p className="help">{t("accountThemeLead")}</p>
      <div className="row" role="group" aria-label={t("accountTheme")}>
        {(["light", "dark"] as const).map((m) => (
          <button
            key={m}
            type="button"
            className={`btn ${theme === m ? "btn-soft" : "btn-ghost"}`}
            aria-pressed={theme === m}
            onClick={() => setTheme(m)}
          >
            {theme === m ? "✓ " : ""}
            {m === "light" ? t("themeLight") : t("themeDark")}
          </button>
        ))}
      </div>
    </section>
  );
}

function PasswordSection() {
  const { t } = useT();
  const uid = useId();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<"" | "wrong" | "weak" | "mismatch" | "sso" | "rate" | "failed">("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setDone(false);
    if (next.length < 8) return setProblem("weak");
    if (next !== confirm) return setProblem("mismatch");
    setBusy(true);
    setProblem("");
    try {
      await apiFetch("/v1/me/password", { method: "POST", body: JSON.stringify({ current_password: current, new_password: next }) });
      setDone(true);
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "";
      setProblem(
        code === "WRONG_PASSWORD" ? "wrong" : code === "WEAK_PASSWORD" ? "weak" : code === "NO_PASSWORD" ? "sso" : code === "RATE_LIMITED" ? "rate" : "failed",
      );
    } finally {
      setBusy(false);
    }
  }

  const msg =
    problem === "wrong"
      ? t("accountPwWrong")
      : problem === "weak"
        ? t("accountPwWeak")
        : problem === "mismatch"
          ? t("accountPwMismatch")
          : problem === "sso"
            ? t("accountPwSso")
            : problem === "rate"
              ? t("accountPwRate")
              : problem === "failed"
                ? t("accountPwFailed")
                : "";

  return (
    <form className="panel panel-pad account-section" onSubmit={submit} noValidate aria-labelledby={`${uid}-h`}>
      <h2 id={`${uid}-h`}>{t("accountPwTitle")}</h2>
      <label className="lbl" htmlFor={`${uid}-c`}>
        {t("accountPwCurrent")}
      </label>
      <input
        id={`${uid}-c`}
        className="field"
        type="password"
        autoComplete="current-password"
        value={current}
        aria-invalid={problem === "wrong" || undefined}
        onChange={(e) => {
          setCurrent(e.target.value);
          setProblem("");
          setDone(false);
        }}
      />
      <label className="lbl" htmlFor={`${uid}-n`} style={{ marginTop: 12 }}>
        {t("accountPwNew")}
      </label>
      <input
        id={`${uid}-n`}
        className="field"
        type="password"
        autoComplete="new-password"
        minLength={8}
        value={next}
        aria-invalid={problem === "weak" || undefined}
        aria-describedby={`${uid}-help`}
        onChange={(e) => {
          setNext(e.target.value);
          setProblem("");
          setDone(false);
        }}
      />
      <p id={`${uid}-help`} className="help">
        {t("accountPwHelp")}
      </p>
      <label className="lbl" htmlFor={`${uid}-r`}>
        {t("accountPwConfirm")}
      </label>
      <input
        id={`${uid}-r`}
        className="field"
        type="password"
        autoComplete="new-password"
        value={confirm}
        aria-invalid={problem === "mismatch" || undefined}
        onChange={(e) => {
          setConfirm(e.target.value);
          setProblem("");
          setDone(false);
        }}
      />
      <p role={msg ? "alert" : "status"} className={msg ? "field-err" : "tiny hint-ok"} style={{ minHeight: 18, margin: "8px 0" }}>
        {msg || (done ? t("accountPwDone") : "")}
      </p>
      <button type="submit" className="btn btn-primary" disabled={busy || !current || !next || !confirm}>
        {t("accountPwSubmit")}
      </button>
    </form>
  );
}

function TokensSection() {
  const { t } = useT();
  const rel = useFormatRelative();
  const uid = useId();
  const [tokens, setTokens] = useState<Pat[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [name, setName] = useState("");
  const [nameErr, setNameErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState<NewPat | null>(null);
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState<Pat | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setLoadErr(false);
    apiFetch<{ tokens: Pat[] }>("/v1/me/tokens")
      .then((r) => setTokens(r.tokens))
      .catch(() => {
        setTokens([]);
        setLoadErr(true);
      });
  }, []);
  useEffect(load, [load]);

  async function create(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    setNotice("");
    setError("");
    if (!n || n.length > 80) return setNameErr(true);
    setBusy(true);
    try {
      const made = await apiFetch<NewPat>("/v1/me/tokens", { method: "POST", body: JSON.stringify({ name: n }) });
      setFresh(made);
      setCopied(false);
      setName("");
      setTokens((cur) => [{ id: made.id, name: made.name, prefix: made.prefix, created_at: new Date().toISOString(), last_used_at: null }, ...(cur ?? [])]);
    } catch (err) {
      setError(err instanceof ApiError && err.code === "TOO_MANY_TOKENS" ? t("tokenTooMany") : t("tokenCreateFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function revoke(p: Pat) {
    setNotice("");
    setError("");
    try {
      await apiFetch(`/v1/me/tokens/${p.id}`, { method: "DELETE" });
      setTokens((cur) => (cur ?? []).filter((x) => x.id !== p.id));
      if (fresh?.id === p.id) setFresh(null);
      setNotice(t("tokenRevoked"));
    } catch {
      setError(t("tokenRevokeFailed"));
    }
  }

  async function copy() {
    if (!fresh) return;
    try {
      await navigator.clipboard.writeText(fresh.token);
      setCopied(true);
    } catch {
      /* clipboard blocked: the token stays selectable in the box */
    }
  }

  return (
    <section className="panel panel-pad account-section" aria-labelledby={`${uid}-h`}>
      <h2 id={`${uid}-h`}>{t("tokensTitle")}</h2>
      <p className="help">{t("tokensLead")}</p>

      <form onSubmit={create} noValidate>
        <label className="lbl" htmlFor={`${uid}-n`}>
          {t("tokenName")}
        </label>
        <div className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
          <input
            id={`${uid}-n`}
            className="field"
            value={name}
            maxLength={100}
            autoComplete="off"
            aria-invalid={nameErr || undefined}
            aria-describedby={`${uid}-ne`}
            onChange={(e) => {
              setName(e.target.value);
              setNameErr(false);
            }}
          />
          <button type="submit" className="btn btn-primary" disabled={busy} style={{ minHeight: 40 }}>
            {t("tokenCreate")}
          </button>
        </div>
        <p id={`${uid}-ne`} role="alert" className="field-err" style={{ minHeight: 18 }}>
          {nameErr ? t("tokenNameRequired") : ""}
        </p>
      </form>

      {fresh && (
        <div className="token-new" role="status">
          <strong>{t("tokenNewTitle")}</strong>
          <p className="help" style={{ margin: "2px 0 8px" }}>
            {t("tokenNewBody")}
          </p>
          <code className="token-value" tabIndex={0}>
            {fresh.token}
          </code>
          <div className="row" style={{ marginTop: 8 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copy()}>
              {copied ? `✓ ${t("tokenCopied")}` : t("tokenCopy")}
            </button>
            <button type="button" className="btn btn-soft btn-sm" onClick={() => setFresh(null)}>
              {t("tokenDone")}
            </button>
          </div>
        </div>
      )}

      <p role="status" className="tiny hint-ok" style={{ minHeight: 18, margin: "8px 0 0" }}>
        {notice}
      </p>
      {error ? (
        <p role="alert" className="field-err">
          {error}
        </p>
      ) : null}

      {tokens === null ? (
        <p className="muted tiny">{t("loadingGeneric")}</p>
      ) : loadErr ? (
        <p role="alert" className="field-err">
          {t("tokensLoadFailed")}{" "}
          <button type="button" className="btn btn-ghost btn-sm" onClick={load}>
            {t("reload")}
          </button>
        </p>
      ) : tokens.length === 0 ? (
        <p className="muted">{t("tokensNone")}</p>
      ) : (
        <ul className="session-list" style={{ marginTop: 8 }}>
          {tokens.map((p) => (
            <li key={p.id}>
              <div style={{ minWidth: 0 }}>
                <strong>{p.name}</strong> <code className="muted tiny">{p.prefix}…</code>
                <div className="muted tiny">
                  {t("tokenCreatedOn", { when: rel(p.created_at) })} · {p.last_used_at ? t("tokenLastUsed", { when: rel(p.last_used_at) }) : t("tokenNeverUsed")}
                </div>
              </div>
              <button type="button" className="btn btn-danger btn-sm" aria-label={t("tokenRevokeAria", { name: p.name })} onClick={() => setRevoking(p)}>
                {t("tokenRevoke")}
              </button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={!!revoking}
        title={t("tokenRevokeTitle")}
        body={t("tokenRevokeBody")}
        confirmLabel={t("tokenRevoke")}
        onConfirm={() => {
          const p = revoking;
          setRevoking(null);
          if (p) void revoke(p);
        }}
        onCancel={() => setRevoking(null)}
      />
    </section>
  );
}

/** /account — password, personal access tokens and theme. Lives in the list-mode app shell (no workspace needed). */
export function AccountPage() {
  const { t } = useT();
  const [signedIn, setSignedIn] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    let live = true;
    workspaceApi.me().then((m) => live && setSignedIn(!!m));
    return () => {
      live = false;
    };
  }, []);

  return (
    <AppShell mode="list" crumbs={[{ label: t("accountTitle") }]}>
      <div className="ws-page-head">
        <div>
          <h1>{t("accountTitle")}</h1>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            {t("accountLead")}
          </p>
        </div>
      </div>
      {signedIn === undefined ? (
        <div role="status" aria-busy="true">
          <span className="sr-only">{t("loadingGeneric")}</span>
          <div className="skel skel-card" aria-hidden="true" style={{ maxWidth: 560 }} />
        </div>
      ) : !signedIn ? (
        <div className="empty-hero">
          <p>{t("accountSignedOut")}</p>
          <div className="actions">
            <Link href="/workspaces" className="btn btn-primary">
              {t("signIn")}
            </Link>
          </div>
        </div>
      ) : (
        <div className="account-stack">
          <AppearanceSection />
          <PasswordSection />
          <TokensSection />
        </div>
      )}
    </AppShell>
  );
}
