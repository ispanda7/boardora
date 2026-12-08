"use client";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useT } from "@/lib/i18n";
import { workspaceApi, type Workspace } from "@/lib/api";
import { ApiError } from "@/lib/client-fetch";
import { avatarColor, workspaceMonogram } from "@/lib/avatar-color";
import { DEMO } from "@/lib/seed-ids";
import { CreateWorkspaceForm } from "@/components/CreateWorkspaceForm";
import { PageError } from "@/components/PageError";
import { RoleChip } from "@/components/RoleChip";
import { AppShell } from "@/components/shell/AppShell";

type Status = "loading" | "ok" | "empty" | "error" | "auth";

/** Accepts a bare code or a pasted /join/<code> link. */
function inviteToken(raw: string): string {
  const v = raw.trim();
  const m = v.match(/\/join\/([^/?#\s]+)/);
  return m ? m[1]! : v;
}

function JoinPanel() {
  const { t } = useT();
  const router = useRouter();
  const id = useId();
  const [code, setCode] = useState("");
  const [bad, setBad] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    const token = inviteToken(code);
    if (!token) return setBad(true);
    router.push(`/join/${encodeURIComponent(token)}`);
  }

  return (
    <form className="panel" id="join" onSubmit={submit} noValidate aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>{t("wsJoinWithCode")}</h2>
      <p>{t("wsJoinHint")}</p>
      <label className="lbl" htmlFor={id}>
        {t("wsInviteCode")}
      </label>
      <input
        id={id}
        className="field"
        value={code}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        placeholder={t("wsInviteCodePlaceholder")}
        onChange={(e) => {
          setCode(e.target.value);
          setBad(false);
        }}
        aria-invalid={bad || undefined}
        aria-describedby={`${id}-help${bad ? ` ${id}-err` : ""}`}
        style={bad ? { borderColor: "var(--sn-danger)" } : undefined}
      />
      <p className="help" id={`${id}-help`}>
        {t("wsInviteCodeHelp")}
      </p>
      <p id={`${id}-err`} role="alert" className="field-err" style={{ minHeight: 18, marginTop: 0 }}>
        {bad ? t("wsInviteCodeEmpty") : ""}
      </p>
      <button type="submit" className="btn btn-ghost">
        {t("joinConfirm")}
      </button>
    </form>
  );
}

function WorkspaceCard({ w }: { w: Workspace }) {
  const { t } = useT();
  const joined = w.members.filter((m) => m.joined_at).length;
  return (
    <Link className="ws-card" href={`/workspaces/${w.id}`}>
      <div className="top">
        <span className="mono" style={{ background: avatarColor(w.name) }} aria-hidden="true">
          {workspaceMonogram(w.name)}
        </span>
        <div>
          <strong>{w.name}</strong>
          <RoleChip role={w.my_role} style={{ marginTop: 4 }} />
        </div>
      </div>
      <div className="facts">
        <span>{joined === 1 ? t("wsMemberOne") : t("wsMemberMany", { n: joined })}</span>
      </div>
    </Link>
  );
}

function WorkspacesPageInner() {
  const { t } = useT();
  const search = useSearchParams();
  const [list, setList] = useState<Workspace[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  // Dev-only: ?empty=1 forces the empty hero for screenshots/capture.
  const forceEmpty = search.get("empty") === "1" && process.env.NODE_ENV !== "production";

  const load = useCallback(() => {
    setStatus("loading");
    workspaceApi
      .list()
      .then((rows) => {
        setList(rows);
        setStatus(forceEmpty ? "empty" : rows.length ? "ok" : "empty");
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) setStatus("auth");
        else setStatus("error");
      });
  }, [forceEmpty]);

  useEffect(() => {
    load();
  }, [load]);

  const shellWorkspaces = useMemo(() => list.map((w) => ({ id: w.id, name: w.name, role: w.my_role })), [list]);
  const showEmpty = status === "empty" || forceEmpty;

  return (
    <AppShell mode="list" workspaces={shellWorkspaces}>
      {status === "auth" ? (
        <div className="empty-hero">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="mark" src="/brand/boardora-mark.svg" alt="" />
          <h1>{t("needLogin")}</h1>
          <p>{t("loginHint")}</p>
          <div className="actions">
            <Link href={`/login/${DEMO.wsDesign}`} className="btn btn-primary">
              {t("goSignIn")}
            </Link>
          </div>
        </div>
      ) : (
        <>
          {showEmpty ? (
            <div className="empty-hero">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="mark" src="/brand/boardora-mark.svg" alt="" />
              <h1>{t("wsEmptyHeroTitle")}</h1>
              <p>{t("wsEmptyHeroBody")}</p>
              <div className="actions">
                <a className="btn btn-primary" href="#create">
                  {t("wsCreateWorkspace")}
                </a>
                <a className="btn btn-ghost" href="#join">
                  {t("wsJoinWithCode")}
                </a>
              </div>
            </div>
          ) : (
            <>
              <div className="ws-page-head">
                <div>
                  <h1>{t("yourWorkspaces")}</h1>
                  <p className="muted" style={{ margin: "4px 0 0" }}>
                    {t("wsListLead")}
                  </p>
                </div>
                <div className="row">
                  <a className="btn btn-ghost" href="#join">
                    {t("wsJoinWithCode")}
                  </a>
                  <a className="btn btn-primary" href="#create">
                    {t("wsCreateWorkspace")}
                  </a>
                </div>
              </div>

              {status === "loading" && (
                <div role="status" aria-busy="true">
                  <span className="sr-only">{t("loadingWorkspaces")}</span>
                  <div className="ws-cards" aria-hidden="true">
                    <div className="skel skel-card" style={{ height: 148, borderRadius: 14 }} />
                    <div className="skel skel-card" style={{ height: 148, borderRadius: 14 }} />
                    <div className="skel skel-card" style={{ height: 148, borderRadius: 14 }} />
                  </div>
                </div>
              )}
              {status === "error" && <PageError title={t("wsListErrorTitle")} onRetry={load} />}
              {status === "ok" && (
                <div className="ws-cards">
                  {list.map((w) => (
                    <WorkspaceCard key={w.id} w={w} />
                  ))}
                </div>
              )}
            </>
          )}

          <div className="create-panel" id="create">
            <CreateWorkspaceForm onCreated={load} />
            <JoinPanel />
          </div>
        </>
      )}
    </AppShell>
  );
}

export default function WorkspacesPage() {
  return (
    <Suspense fallback={null}>
      <WorkspacesPageInner />
    </Suspense>
  );
}
