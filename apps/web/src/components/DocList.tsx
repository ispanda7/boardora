"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n";
import { docApi, type Doc, type DocTemplateId } from "@/lib/docs";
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
  const [template, setTemplate] = useState<DocTemplateId>("blank");
  const [importing, setImporting] = useState(false);
  const [importErr, setImportErr] = useState(false);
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
    const d = await docApi.create(workspaceId, n, template === "blank" ? undefined : template);
    router.push(`/workspaces/${workspaceId}/docs/${d.id}`);
  }

  /** .md file -> new doc (the server converts Markdown and picks the first heading as the title). */
  async function onImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImporting(true);
    setImportErr(false);
    try {
      const markdown = await file.text();
      const d = await docApi.importMarkdown(workspaceId, markdown);
      router.push(`/workspaces/${workspaceId}/docs/${d.id}`);
    } catch {
      setImportErr(true);
      setImporting(false);
    }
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
          <div className="create-col">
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
            <label htmlFor={`${id}-tpl`} className="lbl">
              {t("docTemplate")}
            </label>
            <select id={`${id}-tpl`} className="field" value={template} onChange={(e) => setTemplate(e.target.value as DocTemplateId)} style={{ marginBottom: 14 }}>
              <option value="blank">{t("docTplBlank")}</option>
              <option value="prd">{t("docTplPrd")}</option>
              <option value="spec">{t("docTplSpec")}</option>
              <option value="meeting">{t("docTplMeeting")}</option>
            </select>
            <button type="submit" className="btn btn-primary">
              {t("createDoc")}
            </button>
          </form>
          <section className="panel import-panel" aria-labelledby={`${id}-i`}>
            <h2 id={`${id}-i`}>{t("importDoc")}</h2>
            <p>{t("importDocHelp")}</p>
            <label htmlFor={`${id}-file`} className="sr-only">
              {t("importDoc")}
            </label>
            <input
              id={`${id}-file`}
              type="file"
              accept=".md,.markdown,text/markdown,text/plain"
              className="field"
              disabled={importing}
              aria-describedby={`${id}-ie`}
              onChange={(e) => void onImport(e)}
            />
            <p id={`${id}-ie`} role={importErr ? "alert" : "status"} className={importErr ? "field-err" : "help"} style={{ minHeight: 18, margin: "6px 0 0" }}>
              {importErr ? t("importFailed") : importing ? t("importBusy") : ""}
            </p>
          </section>
          </div>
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
