"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n";
import { boardApi, type Board } from "@/lib/boards";
import { AppShell } from "./shell/AppShell";
import { useShell } from "./shell/ShellContext";
import { canCreate } from "./shell/TopBar";

function BoardListBody({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const router = useRouter();
  const { role } = useShell();
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [boards, setBoards] = useState<Omit<Board, "scene">[] | null>(null);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [bad, setBad] = useState(false);
  useEffect(() => {
    boardApi.list(workspaceId).then(setBoards).catch(() => setBoards([]));
  }, [workspaceId]);

  // "New board" from the top bar and Home links here with ?new=1: put the cursor in the form.
  const ready = boards !== null;
  useEffect(() => {
    if (ready && new URLSearchParams(window.location.search).get("new") === "1") nameRef.current?.focus();
  }, [ready]);

  if (boards === null) {
    return (
      <div role="status" aria-busy="true">
        <span className="sr-only">{t("loadingBoard")}</span>
        <div aria-hidden="true">
          <div className="skel skel-block" style={{ width: "30%", height: 28 }} />
          <div className="skel skel-card" style={{ marginTop: 16, height: 160 }} />
        </div>
      </div>
    );
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (n.length < 1 || n.length > 80) return setBad(true);
    const b = await boardApi.create(workspaceId, { name: n, description: desc });
    router.push(`/workspaces/${workspaceId}/boards/${b.id}`);
  }
  return (
    <>
      <div className="ws-page-head">
        <h1 id={`${id}-l`}>{t("boards")}</h1>
      </div>
      <div className="create-panel" style={{ marginTop: 0 }}>
        <section className="panel" aria-labelledby={`${id}-l`}>
          {boards.length === 0 ? (
            <p>{t("noBoards")}</p>
          ) : (
            <ul className="session-list">
              {boards.map((b) => (
                <li key={b.id}>
                  <div>
                    <strong>{b.name}</strong>
                    {b.description && <p style={{ margin: "2px 0 0" }}>{b.description}</p>}
                  </div>
                  <Link href={`/workspaces/${workspaceId}/boards/${b.id}`} className="btn btn-ghost btn-sm" aria-label={`${t("openBoard")}: ${b.name}`}>
                    {t("open")}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        {canCreate(role) && (
          <form onSubmit={create} noValidate className="panel" aria-labelledby={`${id}-f`}>
            <h2 id={`${id}-f`}>{t("newBoard")}</h2>
            <label htmlFor={`${id}-n`} className="lbl">
              {t("boardName")}
            </label>
            <input
              id={`${id}-n`}
              ref={nameRef}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setBad(false);
              }}
              aria-invalid={bad || undefined}
              aria-describedby={bad ? `${id}-e` : undefined}
              className="field"
            />
            <p id={`${id}-e`} role="alert" className="field-err" style={{ minHeight: 18, margin: "4px 0 8px" }}>
              {bad ? t("boardNameShort") : ""}
            </p>
            <label htmlFor={`${id}-d`} className="lbl">
              {t("boardDesc")}
            </label>
            <textarea id={`${id}-d`} rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} className="field" style={{ marginBottom: 14 }} />
            <button type="submit" className="btn btn-primary">
              {t("createBoard")}
            </button>
          </form>
        )}
      </div>
    </>
  );
}

export function BoardList({ workspaceId }: { workspaceId: string }) {
  return (
    <AppShell mode="workspace" workspaceId={workspaceId}>
      <BoardListBody workspaceId={workspaceId} />
    </AppShell>
  );
}
