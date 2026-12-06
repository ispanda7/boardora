"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n";
import { docApi, type Doc } from "@/lib/docs";
import { AppShell } from "./shell/AppShell";
import { useShell } from "./shell/ShellContext";
import { canCreate } from "./shell/TopBar";

function DocListBody({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const router = useRouter();
  const { role } = useShell();
  const id = useId();
  const titleRef = useRef<HTMLInputElement>(null);
  const [docs, setDocs] = useState<Omit<Doc, "content">[] | null>(null);
  const [title, setTitle] = useState("");
  const [bad, setBad] = useState(false);
  useEffect(() => {
    docApi.list(workspaceId).then(setDocs).catch(() => setDocs([]));
  }, [workspaceId]);

  // "New doc" from the top bar and Home links here with ?new=1: put the cursor in the form.
  const ready = docs !== null;
  useEffect(() => {
    if (ready && new URLSearchParams(window.location.search).get("new") === "1") titleRef.current?.focus();
  }, [ready]);

  if (docs === null) {
    return (
      <div role="status" aria-busy="true">
        <span className="sr-only">{t("loadingDoc")}</span>
        <div aria-hidden="true">
          <div className="skel skel-block" style={{ width: "30%", height: 28 }} />
          <div className="skel skel-card" style={{ marginTop: 16, height: 160 }} />
        </div>
      </div>
    );
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    const n = title.trim();
    if (n.length < 1 || n.length > 120) return setBad(true);
    const d = await docApi.create(workspaceId, n);
    router.push(`/workspaces/${workspaceId}/docs/${d.id}`);
  }
  return (
    <>
      <div className="ws-page-head">
        <h1 id={`${id}-l`}>{t("docs")}</h1>
      </div>
      <div className="create-panel" style={{ marginTop: 0 }}>
        <section className="panel" aria-labelledby={`${id}-l`}>
          {docs.length === 0 ? (
            <p>{t("noDocs")}</p>
          ) : (
            <ul className="session-list">
              {docs.map((d) => (
                <li key={d.id}>
                  <strong>{d.title}</strong>
                  <Link href={`/workspaces/${workspaceId}/docs/${d.id}`} className="btn btn-ghost btn-sm" aria-label={`${t("openDoc")}: ${d.title}`}>
                    {t("open")}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        {canCreate(role) && (
          <form onSubmit={create} noValidate className="panel" aria-labelledby={`${id}-f`}>
            <h2 id={`${id}-f`}>{t("newDoc")}</h2>
            <label htmlFor={`${id}-t`} className="lbl">
              {t("docTitle")}
            </label>
            <input
              id={`${id}-t`}
              ref={titleRef}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setBad(false);
              }}
              aria-invalid={bad || undefined}
              aria-describedby={bad ? `${id}-e` : undefined}
              className="field"
            />
            <p id={`${id}-e`} role="alert" className="field-err" style={{ minHeight: 18, margin: "4px 0 8px" }}>
              {bad ? t("boardNameShort") : ""}
            </p>
            <button type="submit" className="btn btn-primary">
              {t("createDoc")}
            </button>
          </form>
        )}
      </div>
    </>
  );
}

export function DocList({ workspaceId }: { workspaceId: string }) {
  return (
    <AppShell mode="workspace" workspaceId={workspaceId}>
      <DocListBody workspaceId={workspaceId} />
    </AppShell>
  );
}
