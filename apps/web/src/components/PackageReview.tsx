"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/client-fetch";
import { packageApi, type ContextPackage, type PackageCompare } from "@/lib/packages";
import { boardApi, type Board } from "@/lib/boards";
import { docApi, type Doc } from "@/lib/docs";
import { workspaceApi } from "@/lib/api";
import { can } from "@/lib/permissions";
import type { MemberRole } from "@/lib/workspace";
import { useT } from "@/lib/i18n";
import { downloadUrl } from "@/lib/download";
import { ToolMenu } from "./ToolMenu";
import { ErrorState, LoadingState } from "@/components/StatusUI";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

const Canvas = dynamic(() => import("./ExcalidrawCanvas"), {
  ssr: false,
  loading: () => <div className="tool-skel-block" aria-hidden />,
});

type Sel =
  | { kind: "board"; id: string; revision: number; board?: Board | null }
  | { kind: "doc"; id: string; revision: number; doc?: Doc | null }
  | { kind: "object"; objectId: string; label: string; containerId: string };

function DocPreview({ doc }: { doc: Doc }) {
  const editor = useEditor({
    immediatelyRender: false,
    editable: false,
    extensions: [StarterKit],
    content: doc.content,
  });
  if (!editor) return <div className="tool-skel-block" aria-hidden />;
  return (
    <div className="prose-doc max-h-[50vh] overflow-auto rounded-md border border-line p-4">
      <EditorContent editor={editor} />
    </div>
  );
}

export function PackageReview({ workspaceId, packageId }: { workspaceId: string; packageId: string }) {
  const { t, lang, setLang } = useT();
  const router = useRouter();
  const [pkg, setPkg] = useState<ContextPackage | null | undefined>(undefined);
  const [role, setRole] = useState<MemberRole>("viewer");
  const [wsName, setWsName] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<Sel | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [namesReady, setNamesReady] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  const [compare, setCompare] = useState<PackageCompare | null | undefined>(undefined);
  const [showCompare, setShowCompare] = useState(false);
  const cid = useId();
  const [otherId, setOtherId] = useState("");
  const [otherErr, setOtherErr] = useState("");
  const [otherBusy, setOtherBusy] = useState(false);
  const [custom, setCustom] = useState<{ other: string; result: PackageCompare } | null>(null);

  useEffect(() => {
    Promise.all([packageApi.get(packageId), workspaceApi.get(workspaceId)])
      .then(([p, w]) => {
        setPkg(p);
        if (w) {
          setRole(w.my_role);
          setWsName(w.name);
        }
        if (p?.item_names) {
          setNames(p.item_names);
          setNamesReady(true);
        }
        if (p?.manifest.items[0]) {
          const it = p.manifest.items[0];
          if (p.preview?.type === "board" && p.preview.id === it.id) {
            setSel({
              kind: "board",
              id: it.id,
              revision: it.revision,
              board: {
                id: it.id,
                workspace_id: p.workspace_id,
                name: p.preview.name,
                description: "",
                scene: p.preview.scene,
                revision: p.preview.revision,
                versions: [],
              },
            });
          } else if (p.preview?.type === "doc" && p.preview.id === it.id) {
            setSel({
              kind: "doc",
              id: it.id,
              revision: it.revision,
              doc: {
                id: it.id,
                workspace_id: p.workspace_id,
                title: p.preview.title,
                content: p.preview.content,
                revision: p.preview.revision,
              },
            });
          } else {
            setSel({ kind: it.type, id: it.id, revision: it.revision });
          }
        }
      })
      .catch(() => setPkg(null));
    packageApi.compareLast(packageId).then(setCompare).catch(() => setCompare(null));
  }, [workspaceId, packageId]);

  useEffect(() => {
    if (!pkg) return;
    if (pkg.item_names && Object.keys(pkg.item_names).length >= pkg.manifest.items.length) {
      setNames(pkg.item_names);
      setNamesReady(true);
      return;
    }
    let cancelled = false;
    (async () => {
      const next: Record<string, string> = { ...(pkg.item_names ?? {}) };
      for (const it of pkg.manifest.items) {
        if (next[it.id]) continue;
        if (it.type === "board") {
          const b = await boardApi.get(it.id);
          if (b) next[it.id] = b.name;
        } else {
          const d = await docApi.get(it.id);
          if (d) next[it.id] = d.title;
        }
      }
      if (!cancelled) {
        setNames(next);
        setNamesReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pkg]);

  useEffect(() => {
    if (!sel || sel.kind === "object") return;
    let cancelled = false;
    (async () => {
      if (sel.kind === "board" && sel.board === undefined) {
        const b = await boardApi.get(sel.id);
        if (!cancelled) setSel({ ...sel, board: b });
      }
      if (sel.kind === "doc" && sel.doc === undefined) {
        const d = await docApi.get(sel.id);
        if (!cancelled) setSel({ ...sel, doc: d });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sel]);

  const maxRev = useMemo(() => {
    if (!pkg) return 0;
    return Math.max(0, ...pkg.manifest.items.map((i) => i.revision));
  }, [pkg]);

  const acRows = useMemo(() => {
    if (!pkg) return [];
    const objectIds = new Set(pkg.manifest.objects.map((o) => o.object_id));
    return pkg.manifest.criteria.map((c) => {
      if (c.object_id && !objectIds.has(c.object_id)) {
        return { id: c.id, text: c.text, state: "broken" as const };
      }
      if (c.object_id && objectIds.has(c.object_id)) {
        return { id: c.id, text: c.text, state: "included" as const };
      }
      return { id: c.id, text: c.text, state: "included" as const };
    });
  }, [pkg]);

  const brokenExcluded = acRows.some((r) => r.state === "broken");

  if (pkg === undefined) return <LoadingState label={t("loadingGeneric")} />;
  if (pkg === null) return <ErrorState onRetry={() => location.reload()} />;

  const shortHash = pkg.content_hash.slice(0, 8) + "…" + pkg.content_hash.slice(-4);
  const canSend = can(role, "send");
  const hasPrevious = !!compare;
  const shown = custom ? custom.result : compare;
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  async function runCompareOther(e: FormEvent) {
    e.preventDefault();
    const other = otherId.trim();
    setOtherErr("");
    if (!UUID_RE.test(other)) return setOtherErr(t("pkgCompareBadId"));
    setOtherBusy(true);
    try {
      const r = await packageApi.compare(packageId, other);
      if (r) setCustom({ other, result: r });
      else setOtherErr(t("pkgCompareNotFound"));
    } catch {
      setOtherErr(t("pkgCompareFailed"));
    } finally {
      setOtherBusy(false);
    }
  }

  async function exportPkg(format: "json" | "md") {
    setMsg("");
    try {
      await downloadUrl(`/v1/packages/${packageId}/export?format=${format}`);
    } catch {
      setMsg(t("exportFailed"));
    }
  }

  async function send() {
    setBusy(true);
    setMsg("");
    try {
      const run = await packageApi.send(packageId);
      setRunId(run.id);
      router.push(`/workspaces/${workspaceId}/runs/${run.id}`);
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiError && e.code === "changed") setMsg(t("sendBlocked"));
      else setMsg(t("errorBody"));
    }
  }

  const previewTitle =
    sel?.kind === "board"
      ? `${t("pickerBoard")} · ${names[sel.id] ?? ""} · rev ${sel.revision}`
      : sel?.kind === "doc"
        ? `${t("pickerDoc")} · ${names[sel.id] ?? ""} · rev ${sel.revision}`
        : sel?.kind === "object"
          ? sel.label
          : t("toolPreview");

  return (
    <div className="tool pkg">
      <header className="tool-topbar">
        <Link href={`/workspaces/${workspaceId}/boards`} className="tool-icon-btn" aria-label={t("back")}>
          ‹
        </Link>
        <Link href={`/workspaces/${workspaceId}`} className="tool-crumb tool-wide-only">
          {wsName || t("workspaces")}
        </Link>
        <span className="tool-crumb tool-wide-only">/</span>
        <span className="tool-name" aria-label={t("reviewPackage")}>
          {t("reviewPackageShort")}
        </span>
        <span className="tool-frozen">
          {t("toolFrozen")} · rev {maxRev}
        </span>
        <span className="tool-spacer" />
        <button
          type="button"
          className="tool-btn tool-wide-only"
          aria-expanded={showCompare}
          title={hasPrevious ? t("toolCompareLast") : t("toolCompareUnavailable")}
          onClick={() => setShowCompare((v) => !v)}
        >
          {t("toolCompareLast")}
        </button>
        <ToolMenu
          label={t("exportMenu")}
          items={[
            { key: "json", label: t("exportPkgJson"), onSelect: () => exportPkg("json") },
            { key: "md", label: t("exportPkgMd"), onSelect: () => exportPkg("md") },
          ]}
        />
        <button type="button" className="tool-btn" aria-label={t("lang")} onClick={() => setLang(lang === "en" ? "th" : "en")}>
          {t("lang")}
        </button>
        {canSend ? (
          <button type="button" className="tool-btn tool-btn-primary" disabled={busy} onClick={send}>
            <span className="tool-wide-only">{t("confirmSend")}</span>
            <span className="tool-narrow-only">{t("actSend")}</span>
          </button>
        ) : null}
      </header>

      <div className="tool-stage">
        <aside className="tool-panel" style={{ padding: 12 }}>
          <h2>{t("toolContents")}</h2>
          <div className="tool-tree">
            {pkg.manifest.items.map((it) => {
              const label = names[it.id];
              const on = sel && sel.kind === it.type && sel.id === it.id;
              return (
                <div key={it.id}>
                  <button
                    type="button"
                    className={on ? "on" : ""}
                    onClick={() => setSel({ kind: it.type, id: it.id, revision: it.revision })}
                  >
                    {namesReady && label ? (
                      <>
                        {label} · rev {it.revision}
                      </>
                    ) : (
                      <span className="tool-skel" aria-label={t("toolNameLoading")} />
                    )}
                  </button>
                  {pkg.manifest.objects
                    .filter((o) => o.container_id === it.id)
                    .slice(0, 8)
                    .map((o) => (
                      <button
                        key={o.object_id}
                        type="button"
                        style={{ paddingLeft: 20 }}
                        className={sel?.kind === "object" && sel.objectId === o.object_id ? "on" : ""}
                        onClick={() =>
                          setSel({
                            kind: "object",
                            objectId: o.object_id,
                            label: o.label || o.object_id.slice(0, 8),
                            containerId: o.container_id,
                          })
                        }
                      >
                        {o.label || o.kind}
                      </button>
                    ))}
                </div>
              );
            })}
          </div>
          <h2 style={{ marginTop: 18 }}>{t("toolIntegrity")}</h2>
          <div className="tool-hash">sha256: {shortHash}</div>
          <p style={{ color: "var(--sn-text-muted)", fontSize: 12 }}>{t("toolHashHint")}</p>
          <p className="mt-2">
            <strong>{t("packageHash")}</strong> <code>{pkg.content_hash}</code>
          </p>
          {showCompare ? (
            <div className="tool-compare" role="region" aria-label={t("toolCompareTitle")}>
              <strong>{custom ? t("pkgCompareTitleOther", { id: custom.other.slice(0, 8) }) : t("toolCompareTitle")}</strong>
              {shown ? (
                <>
                  <p>
                    {shown.hash_equal ? t("toolCompareHashSame") : t("toolCompareHashDiff")}
                    <br />
                    <code>{shown.previous.content_hash.slice(0, 12)}…</code>
                    {" → "}
                    <code>{pkg.content_hash.slice(0, 12)}…</code>
                  </p>
                  <p>
                    {t("toolCompareAdded", { n: shown.added.length })} · {t("toolCompareRemoved", { n: shown.removed.length })} ·{" "}
                    {t("toolCompareRevChanged", { n: shown.revision_changed.length })}
                  </p>
                  {shown.revision_changed.length > 0 ? (
                    <ul className="mt-1 list-disc pl-4 text-sm">
                      {shown.revision_changed.map((r) => (
                        <li key={r.id}>{(names[r.id] || r.id.slice(0, 8)) + ` ${r.from}→${r.to}`}</li>
                      ))}
                    </ul>
                  ) : null}
                </>
              ) : (
                <p className="text-muted">{t("toolCompareUnavailable")}</p>
              )}
              <form onSubmit={runCompareOther} noValidate className="mt-3">
                <label htmlFor={`${cid}-o`} className="block text-sm font-semibold">
                  {t("pkgCompareWith")}
                </label>
                <input
                  id={`${cid}-o`}
                  className="field mt-1"
                  value={otherId}
                  placeholder={t("pkgCompareOtherId")}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={otherErr ? true : undefined}
                  aria-describedby={`${cid}-oe`}
                  onChange={(e) => {
                    setOtherId(e.target.value);
                    setOtherErr("");
                  }}
                />
                <p id={`${cid}-oe`} role="alert" className="field-err" style={{ minHeight: 18 }}>
                  {otherErr}
                </p>
                <div className="mt-1 flex flex-wrap gap-2">
                  <button type="submit" className="tool-btn" disabled={otherBusy || !otherId.trim()}>
                    {t("pkgCompareRun")}
                  </button>
                  {custom && compare ? (
                    <button type="button" className="tool-btn" onClick={() => setCustom(null)}>
                      {t("toolCompareLast")}
                    </button>
                  ) : null}
                </div>
              </form>
            </div>
          ) : null}
        </aside>

        <div className="tool-preview">
          <div className="pane">
            <h2 style={{ margin: "0 0 8px" }}>
              {t("toolPreview")} ·{" "}
              {sel && (sel.kind === "board" || sel.kind === "doc") && !names[sel.id] ? (
                <span className="tool-skel" aria-label={t("toolNameLoading")} />
              ) : (
                previewTitle
              )}
            </h2>
            <p style={{ color: "var(--sn-text-muted)", fontSize: 13 }}>{t("toolFrozenPreviewHint")}</p>

            {sel?.kind === "board" && sel.board && (
              <div
                className="tool-canvas-wrap mt-3 h-[280px] overflow-hidden rounded-[10px] border border-dashed border-line-strong"
                data-testid="package-board-preview"
              >
                <Canvas initial={{ ...sel.board.scene, appState: { ...sel.board.scene.appState, viewBackgroundColor: "transparent" } }} dark={false} viewMode onScene={() => {}} />
              </div>
            )}
            {sel?.kind === "board" && sel.board === null && <p className="text-danger mt-3">{t("toolPreviewMissing")}</p>}
            {sel?.kind === "board" && sel.board === undefined && (
              <div className="tool-skel-block" aria-label={t("toolPreviewLoading")} />
            )}

            {sel?.kind === "doc" && sel.doc && (
              <div className="mt-3">
                <DocPreview doc={sel.doc} />
              </div>
            )}
            {sel?.kind === "doc" && sel.doc === null && <p className="text-danger mt-3">{t("toolPreviewMissing")}</p>}
            {sel?.kind === "doc" && sel.doc === undefined && (
              <div className="tool-skel-block" aria-label={t("toolPreviewLoading")} />
            )}

            {sel?.kind === "object" && (
              <p className="mt-3 text-sm">
                {sel.label} <code className="text-muted">{sel.objectId}</code>
              </p>
            )}

            {brokenExcluded && <div className="tool-warn">{t("toolBrokenExcludedWarn")}</div>}
            {!canSend && <div className="tool-warn">{t("cannotSend")}</div>}
            {msg ? (
              <div role="alert" className="tool-warn" style={{ background: "#FEECEC", borderColor: "#F5C2C0", color: "#7A1C15" }}>
                {msg}
              </div>
            ) : null}
          </div>
        </div>

        <aside className="tool-right">
          <h2 style={{ margin: "0 0 8px", fontSize: 12, textTransform: "uppercase", color: "var(--sn-text-muted)" }}>{t("toolVsAcceptance")}</h2>
          {acRows.length === 0 ? (
            <p className="text-muted">{t("toolNoCriteria")}</p>
          ) : (
            acRows.map((r) => (
              <div key={r.id} className="tool-ac">
                <input type="checkbox" checked={r.state === "included"} disabled readOnly aria-label={r.id} />
                <span>
                  {r.id} {r.text}
                  {r.state === "broken" ? ` — ${t("toolBrokenExcluded")}` : r.state === "included" ? ` · ${t("toolIncluded")}` : ""}
                </span>
              </div>
            ))
          )}
          <h2 style={{ margin: "16px 0 8px", fontSize: 12, textTransform: "uppercase", color: "var(--sn-text-muted)" }}>{t("toolLastRun")}</h2>
          {runId ? (
            <Link href={`/workspaces/${workspaceId}/runs/${runId}`} className="tool-btn" style={{ width: "100%", marginTop: 8, justifyContent: "center" }}>
              {t("toolOpenResult")}
            </Link>
          ) : (
            <p className="text-muted text-sm">{t("toolNoRunYet")}</p>
          )}
        </aside>
      </div>
    </div>
  );
}
