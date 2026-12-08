"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { ApiError } from "@/lib/client-fetch";
import { boardApi, type BoardVersion, type BoardVersionFull } from "@/lib/boards";
import { docApi, type DocDiff, type DocVersion, type DocVersionFull } from "@/lib/docs";
import { boardThumbnailSvg, type ThumbEl } from "@/lib/board-thumbnail";
import { docPreviewBlocks, liveElementCount } from "@/lib/doc-preview";
import { ConfirmDialog } from "./ConfirmDialog";
import { RelativeTime } from "./RelativeTime";

type Row = { id: string; revision: number; at: string; editor: string; kind?: "auto" | "manual" };
type Loaded = { kind: "board"; v: BoardVersionFull } | { kind: "doc"; v: DocVersionFull };

function authorName(editor: string): string {
  const local = editor.includes("@") ? editor.split("@")[0]! : editor;
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : "—";
}

const DIFF_LIMIT = 12;
const clip = (s: string, n = 120) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Version history for a board or doc (slide-over aside). Click a version to preview it read-only; editors can
 * restore it (saved as a NEW revision server-side) or, for boards, save a manual snapshot. Docs can also be
 * compared with the current version or another saved version. After a restore the page reloads so the live
 * editor (Yjs) picks up the restored content.
 */
export function HistoryPanel({
  kind,
  resourceId,
  canEdit,
  onRestored,
  onClose,
}: {
  kind: "board" | "doc";
  resourceId: string;
  canEdit: boolean;
  onRestored?: () => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const uid = useId();
  const asideRef = useRef<HTMLElement>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [listError, setListError] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Loaded | "loading" | "error" | null>(null);
  const [compareTo, setCompareTo] = useState<string>("current");
  const [diff, setDiff] = useState<DocDiff | "loading" | "error" | null>(null);
  const [confirm, setConfirm] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Focus the panel on open and give focus back to whatever opened it on close.
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    asideRef.current?.focus();
    return () => prev?.focus?.();
  }, []);

  useEffect(() => {
    let live = true;
    setRows(null);
    setListError(false);
    setSelectedId(null);
    const req: Promise<Row[]> = kind === "board" ? boardApi.listVersions(resourceId) : docApi.listVersions(resourceId);
    req
      .then((r) => live && setRows(r))
      .catch(() => {
        if (!live) return;
        setRows([]);
        setListError(true);
      });
    return () => {
      live = false;
    };
  }, [kind, resourceId]);

  // Load the selected version for the preview.
  useEffect(() => {
    if (!selectedId) {
      setLoaded(null);
      return;
    }
    let live = true;
    setLoaded("loading");
    const req: Promise<Loaded> =
      kind === "board"
        ? boardApi.getVersion(resourceId, selectedId).then((v) => ({ kind: "board" as const, v }))
        : docApi.getVersion(resourceId, selectedId).then((v) => ({ kind: "doc" as const, v }));
    req.then((l) => live && setLoaded(l)).catch(() => live && setLoaded("error"));
    return () => {
      live = false;
    };
  }, [kind, resourceId, selectedId]);

  // Docs: diff the selected version against "current" or another version (a = older, b = newer).
  useEffect(() => {
    if (kind !== "doc" || !selectedId || !rows) {
      setDiff(null);
      return;
    }
    let a = selectedId;
    let b = "current";
    if (compareTo !== "current") {
      const sel = rows.find((r) => r.id === selectedId);
      const other = rows.find((r) => r.id === compareTo);
      if (sel && other) {
        [a, b] = sel.revision <= other.revision ? [sel.id, other.id] : [other.id, sel.id];
      }
    }
    let live = true;
    setDiff("loading");
    docApi
      .diffVersions(resourceId, a, b)
      .then((d) => live && setDiff(d))
      .catch(() => live && setDiff("error"));
    return () => {
      live = false;
    };
  }, [kind, resourceId, selectedId, compareTo, rows]);

  function pick(id: string) {
    setSelectedId(id);
    setCompareTo("current");
    setError("");
    setNotice("");
  }

  async function snapshot() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const v: BoardVersion = await boardApi.createSnapshot(resourceId);
      setRows((cur) => [v, ...(cur ?? [])]);
      setNotice(t("historySnapshotSaved"));
    } catch (e) {
      setError(e instanceof ApiError && e.status === 403 ? t("historyRestoreForbidden") : t("historySnapshotFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function restore(v: Row) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (kind === "board") await boardApi.restoreVersion(resourceId, v.id);
      else await docApi.restoreVersion(resourceId, v.id);
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiError && e.status === 409) setError(t("historyRestoreConflict"));
      else if (e instanceof ApiError && e.status === 403) setError(t("historyRestoreForbidden"));
      else setError(t("historyRestoreFailed"));
      return;
    }
    // The live editor still holds the old content in memory: tell the user, then reload.
    window.alert(t("historyRestoredReload"));
    onRestored?.();
    window.location.reload();
  }

  const selectedRow = rows?.find((r) => r.id === selectedId) ?? null;

  const boardThumb = useMemo(() => {
    if (!loaded || typeof loaded === "string" || loaded.kind !== "board") return "";
    return boardThumbnailSvg(loaded.v.scene.elements as unknown as ThumbEl[], { width: 360, height: 220 });
  }, [loaded]);

  const docBlocks = useMemo(
    () => (loaded && typeof loaded !== "string" && loaded.kind === "doc" ? docPreviewBlocks(loaded.v.content) : []),
    [loaded],
  );

  const titleId = `${uid}-title`;

  return (
    <aside
      ref={asideRef}
      tabIndex={-1}
      className="tool-history"
      data-history-panel
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !confirm) {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <header>
        <h2 id={titleId}>{t("historyTitle")}</h2>
        {kind === "board" && canEdit ? (
          <button type="button" className="tool-btn" disabled={busy} onClick={() => void snapshot()}>
            {t("historySnapshot")}
          </button>
        ) : null}
        <button type="button" className="tool-icon-btn" aria-label={t("historyClose")} onClick={onClose}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>

      <div className="tool-history-body">
        {!canEdit ? <p className="tool-history-note">{t("historyViewOnly")}</p> : null}

        <p role="status" className="tool-history-status">
          {notice}
        </p>
        {error ? (
          <p role="alert" className="tool-history-error">
            {error}
          </p>
        ) : null}

        {rows === null ? (
          <p className="tool-history-note">{t("historyLoading")}</p>
        ) : listError ? (
          <p role="alert" className="tool-history-error">
            {t("historyLoadFailed")}
          </p>
        ) : rows.length === 0 ? (
          <p className="tool-history-note">{t("historyEmpty")}</p>
        ) : (
          <ul className="tool-history-list" aria-label={t("historyListLabel")}>
            {rows.map((r, i) => (
              <li key={r.id}>
                <button
                  type="button"
                  className={r.id === selectedId ? "on" : ""}
                  aria-pressed={r.id === selectedId}
                  onClick={() => pick(r.id)}
                >
                  <span className="rev">
                    {t("historyRevision", { n: r.revision })}
                    {i === 0 ? <span className="tool-badge">{t("historyLatest")}</span> : null}
                    {kind === "board" && r.kind ? (
                      <span className="tool-badge">{r.kind === "manual" ? t("historyKindManual") : t("historyKindAuto")}</span>
                    ) : null}
                  </span>
                  <span className="meta">
                    {t("historyBy", { name: authorName(r.editor) })} · <RelativeTime at={r.at} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <section className="tool-history-preview" aria-label={t("historyPreviewTitle")} aria-live="polite">
          {!selectedId ? (
            rows && rows.length > 0 ? (
              <p className="tool-history-note">{t("historySelect")}</p>
            ) : null
          ) : loaded === "loading" || loaded === null ? (
            <p className="tool-history-note">{t("historyPreviewLoading")}</p>
          ) : loaded === "error" ? (
            <p role="alert" className="tool-history-error">
              {t("historyLoadFailed")}
            </p>
          ) : (
            <>
              <h3>
                {t("historyPreviewTitle")}
                {selectedRow ? ` · ${t("historyRevision", { n: selectedRow.revision })}` : ""}
              </h3>

              {loaded.kind === "board" ? (
                <>
                  <p className="tool-history-count">{t("historyBoardSummary", { n: liveElementCount(loaded.v.scene.elements) })}</p>
                  {liveElementCount(loaded.v.scene.elements) === 0 || !boardThumb ? (
                    <p className="tool-history-note">{t("historyPreviewEmpty")}</p>
                  ) : (
                    <div
                      className="tool-history-thumb"
                      role="img"
                      aria-label={t("historyBoardSummary", { n: liveElementCount(loaded.v.scene.elements) })}
                      dangerouslySetInnerHTML={{ __html: boardThumb }}
                    />
                  )}
                </>
              ) : docBlocks.length === 0 ? (
                <p className="tool-history-note">{t("historyPreviewEmpty")}</p>
              ) : (
                <div className="tool-history-doc" tabIndex={0} role="region" aria-label={t("historyPreviewTitle")}>
                  {docBlocks.map((b, i) =>
                    b.kind === "heading" ? (
                      <p key={i} className="h">
                        {b.text}
                      </p>
                    ) : (
                      <p key={i} className={b.kind === "text" ? undefined : b.kind}>
                        {b.kind === "item" ? "• " : ""}
                        {b.text}
                      </p>
                    ),
                  )}
                </div>
              )}

              {kind === "doc" && rows ? (
                <div className="tool-history-diff">
                  <label htmlFor={`${uid}-cmp`}>{t("historyCompareWith")}</label>
                  <select id={`${uid}-cmp`} value={compareTo} onChange={(e) => setCompareTo(e.target.value)}>
                    <option value="current">{t("historyCompareCurrent")}</option>
                    {rows
                      .filter((r) => r.id !== selectedId)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {t("historyRevision", { n: r.revision })}
                        </option>
                      ))}
                  </select>
                  <div role="status" aria-live="polite">
                    {diff === "loading" || diff === null ? (
                      <p className="tool-history-note">{t("historyLoading")}</p>
                    ) : diff === "error" ? (
                      <p className="tool-history-error">{t("historyDiffFailed")}</p>
                    ) : (
                      <DiffSummary diff={diff} />
                    )}
                  </div>
                </div>
              ) : null}

              {canEdit && selectedRow ? (
                <button type="button" className="tool-btn tool-btn-primary tool-history-restore" disabled={busy} onClick={() => setConfirm(selectedRow)}>
                  {t("historyRestore")}
                </button>
              ) : null}
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={!!confirm}
        title={confirm ? t("historyRestoreTitle", { n: confirm.revision }) : ""}
        body={t("historyRestoreBody")}
        confirmLabel={t("historyRestoreConfirm")}
        onConfirm={() => {
          const v = confirm;
          setConfirm(null);
          if (v) void restore(v);
        }}
        onCancel={() => setConfirm(null)}
      />
    </aside>
  );
}

function DiffSummary({ diff }: { diff: DocDiff }) {
  const { t } = useT();
  const total = diff.added.length + diff.removed.length + diff.changed.length;
  if (total === 0) return <p className="tool-history-note">{t("historyDiffNone")}</p>;
  return (
    <div className="tool-history-diff-body">
      <h4>{t("historyDiffTitle")}</h4>
      <p className="tool-history-count">
        <span className="add">{t("historyDiffAdded", { n: diff.added.length })}</span>
        {" · "}
        <span className="del">{t("historyDiffRemoved", { n: diff.removed.length })}</span>
        {" · "}
        <span className="chg">{t("historyDiffChanged", { n: diff.changed.length })}</span>
      </p>
      <ul>
        {diff.added.slice(0, DIFF_LIMIT).map((d) => (
          <li key={`a-${d.id}`} className="add">
            + {clip(d.text)}
          </li>
        ))}
        {diff.removed.slice(0, DIFF_LIMIT).map((d) => (
          <li key={`r-${d.id}`} className="del">
            − {clip(d.text)}
          </li>
        ))}
        {diff.changed.slice(0, DIFF_LIMIT).map((d) => (
          <li key={`c-${d.id}`} className="chg">
            <span className="del">{clip(d.from, 80)}</span> → <span className="add">{clip(d.to, 80)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
