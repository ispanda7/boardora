"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Collaborator, SocketId } from "@excalidraw/excalidraw/types";
import { useT } from "@/lib/i18n";
import { boardApi, type Board, type BoardScene } from "@/lib/boards";
import { createAutosave, type SaveState } from "@/lib/autosave";
import { ensureObjectIds, objectIdOf } from "@/lib/object-ids";
import { apiFetch } from "@/lib/client-fetch";
import { workspaceApi } from "@/lib/api";
import { can } from "@/lib/permissions";
import type { MemberRole } from "@/lib/workspace";
import { useTheme } from "@/lib/theme";
import { downloadBlob, downloadText, safeFileBase } from "@/lib/download";
import { isEmptyScene, templateElements, type BoardTemplateId } from "@/lib/board-templates";
import { linkedBadgeViewportPos } from "@/lib/viewport-coords";
import { collabDocName } from "@/lib/collab-ticket";
import { reconcileElements, type ReconcilableElement } from "@/lib/collab-reconcile";
import { useCollab } from "@/hooks/useCollab";
import { ConfirmDialog } from "./ConfirmDialog";
import { HistoryPanel } from "./HistoryPanel";
import { ToolMenu } from "./ToolMenu";
import { LinkPicker } from "./LinkPicker";
import { PresenceAvatars } from "./PresenceAvatars";
import { SaveIndicator } from "./SaveIndicator";
import type { CanvasApi, ViewportInfo } from "./ExcalidrawCanvas";
import type { Target } from "@/lib/references";

const Canvas = dynamic(() => import("./ExcalidrawCanvas"), {
  ssr: false,
  loading: () => <p className="p-4 text-muted">…</p>,
});

type ToolId = "selection" | "hand" | "sticky" | "rectangle" | "ellipse" | "diamond" | "arrow" | "text" | "freedraw" | "image" | "frame";
type PanelTab = "frames" | "layers" | "reqs";

function layerLabel(el: Record<string, unknown>): string {
  const t = String(el.type ?? "object");
  if (t === "frame") return `Frame · ${String(el.name || "Frame")}`;
  if (t === "text") return `Text · ${String(el.text || "").slice(0, 24) || "…"}`;
  if (t === "freedraw") return "Pen";
  if (t === "arrow" || t === "line") return "Connector";
  const bg = String(el.backgroundColor || "");
  if (bg.toUpperCase() === "#FFD23F") return `Sticky · ${String((el as { text?: string }).text || "").slice(0, 20) || "note"}`;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function layerColor(el: Record<string, unknown>): string {
  const bg = String(el.backgroundColor || "");
  if (bg && bg !== "transparent") return bg;
  return String(el.strokeColor || "#94A3B8");
}

function sendKey(api: CanvasApi | null, key: string, opts: { ctrl?: boolean; shift?: boolean } = {}) {
  const el = document.querySelector(".tool-canvas-wrap .excalidraw") as HTMLElement | null;
  const target = el || document.body;
  target.dispatchEvent(
    new KeyboardEvent("keydown", {
      key,
      code: key.length === 1 ? `Key${key.toUpperCase()}` : key,
      ctrlKey: !!opts.ctrl,
      metaKey: !!opts.ctrl,
      shiftKey: !!opts.shift,
      bubbles: true,
      cancelable: true,
    }),
  );
  void api;
}

export function BoardEditor({ workspaceId, boardId }: { workspaceId: string; boardId: string }) {
  const { t, lang, setLang } = useT();
  const [board, setBoard] = useState<Board | null | undefined>(undefined);
  const [wsName, setWsName] = useState("");
  const [meEmail, setMeEmail] = useState("");
  const [role, setRole] = useState<MemberRole | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [flash, setFlash] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [state, setState] = useState<SaveState>("saved");
  const [conflict, setConflict] = useState(false);
  const [jump, setJump] = useState("");
  const [focusId, setFocusId] = useState<string | null>(null);
  const [warnDelete, setWarnDelete] = useState<{ objectId: string; scene: BoardScene } | null>(null);
  const [name, setName] = useState("");
  const [tool, setTool] = useState<ToolId>("selection");
  const [shapeOpen, setShapeOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelTab>("layers");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [elements, setElements] = useState<Record<string, unknown>[]>([]);
  const [zoom, setZoom] = useState(1);
  const [viewport, setViewport] = useState<ViewportInfo>({
    scrollX: 0,
    scrollY: 0,
    width: 800,
    height: 600,
    zoom: 1,
    offsetLeft: 0,
    offsetTop: 0,
  });
  const [showEmpty, setShowEmpty] = useState(false);
  const [emptyDismissed, setEmptyDismissed] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [picker, setPicker] = useState(false);
  const [linkLabel, setLinkLabel] = useState<string | null>(null);
  const knownDeleted = useRef<Set<string>>(new Set());
  const apiRef = useRef<CanvasApi | null>(null);
  const revision = useRef(0);
  const nameRef = useRef("");
  const sceneRef = useRef<BoardScene | null>(null);
  const save = useRef<ReturnType<typeof createAutosave<BoardScene>> | null>(null);
  const nameTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveChain = useRef(Promise.resolve());
  const suppressY = useRef(false);
  const writingY = useRef(false);
  const { theme } = useTheme();
  const dark = theme === "dark";
  const collab = useCollab(collabDocName("board", boardId));
  const collabActive = collab.ready && !collab.error;

  useEffect(() => {
    setFocusId(new URLSearchParams(location.search).get("focus"));
  }, []);

  useEffect(() => {
    workspaceApi.get(workspaceId).then((w) => {
      if (!w) return;
      setWsName(w.name);
      setRole(w.my_role);
    });
    workspaceApi.me().then((m) => m && setMeEmail(m.email));
  }, [workspaceId]);

  const pushSceneToY = useCallback(
    (s: BoardScene) => {
      if (!collabActive || !collab.ydoc || collab.readOnly) return;
      const yElements = collab.ydoc.getMap<string>("elements");
      writingY.current = true;
      collab.ydoc.transact(() => {
        const seen = new Set<string>();
        for (const el of s.elements as ReconcilableElement[]) {
          if (!el?.id) continue;
          const id = String(el.id);
          seen.add(id);
          const prevRaw = yElements.get(id);
          let prev: ReconcilableElement | undefined;
          try {
            prev = prevRaw ? (JSON.parse(prevRaw) as ReconcilableElement) : undefined;
          } catch {
            prev = undefined;
          }
          if (!prev || (el.version ?? 0) > (prev.version ?? 0) || ((el.version ?? 0) === (prev.version ?? 0) && (el.versionNonce ?? 0) >= (prev.versionNonce ?? 0))) {
            yElements.set(id, JSON.stringify(el));
          }
        }
        // Soft-delete removals are carried as isDeleted on elements; keep map keys.
        void seen;
      });
      writingY.current = false;
    },
    [collabActive, collab.ydoc, collab.readOnly],
  );

  useEffect(() => {
    if (!collabActive || !collab.ydoc || !collab.provider || !board || collab.readOnly) return;
    const seed = () => {
      const yElements = collab.ydoc!.getMap<string>("elements");
      if (yElements.size > 0) return;
      pushSceneToY(board.scene);
    };
    if (collab.provider.isSynced) seed();
    else collab.provider.on("synced", seed);
    return () => {
      collab.provider?.off("synced", seed);
    };
  }, [collabActive, collab.ydoc, collab.provider, collab.readOnly, board, pushSceneToY]);

  useEffect(() => {
    if (!collabActive || !collab.ydoc) return;
    const yElements = collab.ydoc.getMap<string>("elements");
    const applyRemote = () => {
      if (writingY.current) return;
      const remote: ReconcilableElement[] = [];
      yElements.forEach((raw) => {
        try {
          const el = JSON.parse(raw) as ReconcilableElement;
          if (el?.id) remote.push(el);
        } catch {
          /* skip */
        }
      });
      const local = (apiRef.current?.getSceneElementsIncludingDeleted() ?? sceneRef.current?.elements ?? []) as ReconcilableElement[];
      const merged = reconcileElements(local, remote);
      const scene: BoardScene = {
        elements: ensureObjectIds(merged as never) as never,
        appState: { viewBackgroundColor: "transparent" },
      };
      sceneRef.current = scene;
      setElements(scene.elements as Record<string, unknown>[]);
      const api = apiRef.current;
      if (api) {
        suppressY.current = true;
        api.updateScene({ elements: scene.elements as never });
        void Promise.resolve().then(() => {
          suppressY.current = false;
        });
      }
    };
    yElements.observe(applyRemote);
    if (yElements.size) applyRemote();
    return () => yElements.unobserve(applyRemote);
  }, [collabActive, collab.ydoc]);

  async function onScene(s: BoardScene) {
    if (suppressY.current) return;
    sceneRef.current = s;
    setElements(s.elements as Record<string, unknown>[]);
    if (!emptyDismissed && !isEmptyScene(s.elements as { isDeleted?: boolean }[])) setShowEmpty(false);
    for (const el of s.elements) {
      const oid = objectIdOf(el as never);
      if (!oid || !(el as { isDeleted?: boolean }).isDeleted || knownDeleted.current.has(oid)) continue;
      knownDeleted.current.add(oid);
      try {
        const incoming = await apiFetch<{ object_id: string }[]>(
          `/v1/workspaces/${workspaceId}/refs/incoming?object_id=${encodeURIComponent(oid)}`,
        );
        if (incoming.length) {
          setWarnDelete({ objectId: oid, scene: s });
          return;
        }
      } catch {
        /* ignore and save */
      }
    }
    if (collabActive) {
      pushSceneToY(s);
      return;
    }
    save.current?.change(s);
  }

  const collaborators = useMemo(() => {
    const map = new Map<SocketId, Collaborator>();
    for (const p of collab.peers) {
      if (p.userId && collab.ticket?.user.id && p.userId === collab.ticket.user.id && p.clientId === (collab.provider?.awareness?.clientID ?? -1)) {
        continue;
      }
      const selectedElementIds: Record<string, true> = {};
      for (const id of p.selectedElementIds ?? []) selectedElementIds[id] = true;
      map.set(String(p.clientId) as SocketId, {
        username: p.name,
        avatarUrl: undefined,
        color: { background: p.color, stroke: p.color },
        pointer: p.pointer ? { x: p.pointer.x, y: p.pointer.y, tool: "pointer" } : undefined,
        selectedElementIds,
        id: p.userId,
      });
    }
    return map;
  }, [collab.peers, collab.ticket, collab.provider]);

  useEffect(() => {
    boardApi.get(boardId).then((b) => {
      if (b) {
        b.scene = { ...b.scene, elements: ensureObjectIds(b.scene.elements as never) as never };
        revision.current = b.revision;
        nameRef.current = b.name;
        sceneRef.current = b.scene;
        setName(b.name);
        setElements(b.scene.elements as Record<string, unknown>[]);
        const empty = isEmptyScene(b.scene.elements as { isDeleted?: boolean }[]);
        setShowEmpty(empty);
        setEmptyDismissed(!empty);
      }
      setBoard(b);
    });
  }, [boardId]);

  const persist = useCallback((fields: { scene?: BoardScene; name?: string }) => {
    const run = async () => {
      const r = await boardApi.save(boardId, {
        base_revision: revision.current,
        scene: fields.scene,
        name: fields.name,
      });
      if ("conflict" in r) {
        // Collab may have advanced the revision; refresh and retry once for name-only.
        revision.current = r.revision;
        if (fields.scene === undefined && fields.name !== undefined) {
          const again = await boardApi.save(boardId, {
            base_revision: revision.current,
            name: fields.name,
          });
          if ("conflict" in again) {
            setConflict(true);
            throw new Error("conflict");
          }
          revision.current = again.revision;
        } else {
          setConflict(true);
          throw new Error("conflict");
        }
      } else {
        revision.current = r.revision;
      }
      if (fields.name !== undefined) {
        setBoard((cur) => (cur ? { ...cur, name: fields.name! } : cur));
      }
      boardApi.get(boardId).then((b) => b && setBoard((cur) => cur && { ...cur, versions: b.versions, name: b.name }));
    };
    const next = saveChain.current.then(run, run);
    saveChain.current = next.catch(() => {});
    return next;
  }, [boardId]);

  useEffect(() => {
    const a = createAutosave<BoardScene>({
      onState: setState,
      save: async (scene) => {
        sceneRef.current = scene;
        if (collabActive) return;
        await persist({ scene, name: nameRef.current });
      },
    });
    save.current = a;
    const hide = () => {
      if (document.visibilityState === "hidden") void a.flush();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      if (nameTimer.current) clearTimeout(nameTimer.current);
      void a.flush().finally(() => a.dispose());
    };
  }, [boardId, persist, collabActive]);

  function onNameChange(next: string) {
    if (collab.readOnly) return;
    setName(next);
    nameRef.current = next;
    setState("dirty");
    if (nameTimer.current) clearTimeout(nameTimer.current);
    nameTimer.current = setTimeout(() => {
      void (async () => {
        try {
          setState("saving");
          await persist({
            name: next.trim() || nameRef.current,
            scene: collabActive ? undefined : sceneRef.current ?? undefined,
          });
          setState("saved");
        } catch {
          setState("error");
        }
      })();
    }, 600);
  }

  const applyTool = useCallback((id: ToolId) => {
    setTool(id);
    setShapeOpen(id === "rectangle" || id === "ellipse" || id === "diamond" ? shapeOpen : false);
    const api = apiRef.current;
    if (!api) return;
    if (id === "sticky") {
      api.setActiveTool({ type: "rectangle" });
      api.updateScene({
        appState: {
          currentItemBackgroundColor: "#FFD23F",
          currentItemStrokeColor: "#0A0F1C",
          currentItemFillStyle: "solid",
        } as never,
      });
      return;
    }
    const map: Record<Exclude<ToolId, "sticky">, string> = {
      selection: "selection",
      hand: "hand",
      rectangle: "rectangle",
      ellipse: "ellipse",
      diamond: "diamond",
      arrow: "arrow",
      text: "text",
      freedraw: "freedraw",
      image: "image",
      frame: "frame",
    };
    api.setActiveTool({ type: map[id] as never });
    if (id === "rectangle" || id === "ellipse" || id === "diamond") {
      api.updateScene({
        appState: {
          currentItemBackgroundColor: "#ffffff",
          currentItemStrokeColor: "#0066D6",
        } as never,
      });
    }
  }, [shapeOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShapeOpen(false);
        setMenu(null);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement)?.isContentEditable) return;
      // Typing in menus / the history panel must not switch drawing tools.
      if ((e.target as HTMLElement)?.closest?.("[data-history-panel], [role='menu'], dialog")) return;
      if (e.code === "Space" && !e.repeat) {
        // Excalidraw pans on Space natively
        return;
      }
      const k = e.key.toLowerCase();
      const map: Record<string, ToolId> = {
        v: "selection",
        h: "hand",
        s: "sticky",
        r: "rectangle",
        a: "arrow",
        t: "text",
        p: "freedraw",
        i: "image",
        f: "frame",
      };
      if (map[k] && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (k === "r") setShapeOpen(true);
        applyTool(map[k]!);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [applyTool]);

  const live = useMemo(
    () => (elements as { isDeleted?: boolean; id?: string }[]).filter((e) => !e.isDeleted),
    [elements],
  );

  const frames = useMemo(() => live.filter((e) => (e as { type?: string }).type === "frame"), [live]);
  const selected = useMemo(() => live.filter((e) => selectedIds.includes(String((e as { id: string }).id))), [live, selectedIds]);

  const linkedBadges = useMemo(() => {
    return live
      .map((el) => {
        const label = (el as { customData?: { ref_label?: string } }).customData?.ref_label;
        if (!label) return null;
        const { x, y } = linkedBadgeViewportPos(
          {
            x: Number((el as { x: number }).x),
            y: Number((el as { y: number }).y),
            width: Number((el as { width?: number }).width),
            height: Number((el as { height?: number }).height),
          },
          viewport,
        );
        return { id: String((el as { id: string }).id), label, x, y };
      })
      .filter(Boolean) as { id: string; label: string; x: number; y: number }[];
  }, [live, viewport]);

  const bounds = useMemo(() => {
    if (!live.length) return { minX: 0, minY: 0, maxX: 1000, maxY: 600 };
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const el of live) {
      const x = Number((el as { x: number }).x);
      const y = Number((el as { y: number }).y);
      const w = Number((el as { width: number }).width) || 0;
      const h = Number((el as { height: number }).height) || 0;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + w);
      maxY = Math.max(maxY, y + h);
    }
    return { minX, minY, maxX, maxY };
  }, [live]);

  function selectElement(id: string) {
    apiRef.current?.updateScene({ appState: { selectedElementIds: { [id]: true } } as never });
    const el = apiRef.current?.getSceneElements().find((e) => e.id === id);
    if (el) apiRef.current?.scrollToContent(el, { fitToViewport: false });
  }

  function setZoomValue(next: number) {
    const z = Math.min(3, Math.max(0.1, next));
    setZoom(z);
    apiRef.current?.updateScene({ appState: { zoom: { value: z as never } } as never });
  }

  function applyTemplate(kind: BoardTemplateId) {
    setEmptyDismissed(true);
    setShowEmpty(false);
    if (kind === "blank") return;
    const api = apiRef.current;
    const els = templateElements(kind);
    if (!api) {
      const scene = { elements: els, appState: board?.scene.appState };
      setElements(els as Record<string, unknown>[]);
      save.current?.change(scene as BoardScene);
      return;
    }
    const current = api.getSceneElementsIncludingDeleted();
    api.updateScene({ elements: [...current, ...(els as never[])] as never });
    const scene: BoardScene = {
      elements: ensureObjectIds([...current, ...(els as never[])] as never) as never,
      appState: { viewBackgroundColor: api.getAppState().viewBackgroundColor },
    };
    setElements(scene.elements as Record<string, unknown>[]);
    save.current?.change(scene);
  }

  function updateSelected(patch: Record<string, unknown>) {
    const api = apiRef.current;
    if (!api || !selectedIds.length) return;
    const next = api.getSceneElements().map((el) => (selectedIds.includes(el.id) ? { ...el, ...patch } : el));
    api.updateScene({ elements: next as never });
  }

  function duplicateSelected() {
    sendKey(apiRef.current, "d", { ctrl: true });
  }

  function lockSelected() {
    updateSelected({ locked: true });
  }

  function deleteSelected() {
    sendKey(apiRef.current, "Delete");
    setMenu(null);
  }

  function bringToFront() {
    const api = apiRef.current;
    if (!api || !selectedIds.length) return;
    const all = [...api.getSceneElements()];
    const sel = all.filter((e) => selectedIds.includes(e.id));
    const rest = all.filter((e) => !selectedIds.includes(e.id));
    api.updateScene({ elements: [...rest, ...sel] as never });
    setMenu(null);
  }

  function sendToBack() {
    const api = apiRef.current;
    if (!api || !selectedIds.length) return;
    const all = [...api.getSceneElements()];
    const sel = all.filter((e) => selectedIds.includes(e.id));
    const rest = all.filter((e) => !selectedIds.includes(e.id));
    api.updateScene({ elements: [...sel, ...rest] as never });
    setMenu(null);
  }

  function onPickLink(tg: Target) {
    setPicker(false);
    setLinkLabel(tg.label);
    updateSelected({
      customData: {
        ...((selected[0] as { customData?: Record<string, unknown> } | undefined)?.customData ?? {}),
        object_id: objectIdOf(selected[0] as never) || crypto.randomUUID(),
        ref_label: tg.label,
        ref_id: tg.ref.object_id,
        ref_type: tg.ref.type,
      },
    });
    setMenu(null);
  }

  function say(kind: "ok" | "err", text: string) {
    setFlash({ kind, text });
    setTimeout(() => setFlash((f) => (f && f.text === text ? null : f)), 4000);
  }

  /** PNG / SVG go through Excalidraw's exporters (loaded on demand); .excalidraw is the plain scene JSON. */
  async function exportBoard(format: "png" | "svg" | "excalidraw") {
    const api = apiRef.current;
    const els = api?.getSceneElements() ?? [];
    if (!api || els.length === 0) return say("err", t("exportEmpty"));
    const base = safeFileBase(nameRef.current || name, "board");
    try {
      const files = api.getFiles();
      if (format === "excalidraw") {
        const payload = {
          type: "excalidraw",
          version: 2,
          source: location.origin,
          elements: els,
          appState: { viewBackgroundColor: "#ffffff", gridSize: null },
          files,
        };
        downloadText(JSON.stringify(payload, null, 2), `${base}.excalidraw`, "application/json");
        return;
      }
      const lib = await import("@excalidraw/excalidraw");
      const appState = { ...api.getAppState(), exportBackground: true, viewBackgroundColor: "#ffffff", exportWithDarkMode: false };
      if (format === "png") {
        const blob = await lib.exportToBlob({ elements: els, appState, files, mimeType: "image/png", exportPadding: 24 });
        downloadBlob(blob, `${base}.png`);
      } else {
        const svg = await lib.exportToSvg({ elements: els, appState, files, exportPadding: 24 });
        downloadText(new XMLSerializer().serializeToString(svg), `${base}.svg`, "image/svg+xml");
      }
    } catch {
      say("err", t("exportFailed"));
    }
  }

  if (board === undefined) return <p className="p-6 text-muted">{t("loadingBoard")}</p>;
  if (board === null)
    return (
      <div className="p-6">
        <Link href={`/workspaces/${workspaceId}/boards`} className="text-primary-text underline">
          {t("back")}
        </Link>
      </div>
    );

  const shapeActive = tool === "rectangle" || tool === "ellipse" || tool === "diamond";
  const selLabel =
    selected.length === 1
      ? layerLabel(selected[0] as Record<string, unknown>)
      : selected.length > 1
        ? t("toolMultiSelect", { n: selected.length })
        : "";

  return (
    <div className="tool">
      <header className="tool-topbar">
        <Link href={`/workspaces/${workspaceId}`} className="tool-icon-btn" aria-label={t("toolBackWs")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <button
          type="button"
          className="tool-icon-btn tool-panel-toggle"
          aria-label={t("toolBoardIndex")}
          aria-expanded={panelOpen}
          onClick={() => setPanelOpen((v) => !v)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5" />
          </svg>
        </button>
        <Link href={`/workspaces/${workspaceId}`} className="tool-crumb tool-wide-only">
          {wsName || t("workspaces")}
        </Link>
        <span className="tool-crumb tool-wide-only">/</span>
        <input
          className="tool-name"
          value={name}
          aria-label={t("boardName")}
          onChange={(e) => onNameChange(e.target.value)}
          onBlur={() => {
            if (nameTimer.current) {
              clearTimeout(nameTimer.current);
              nameTimer.current = null;
            }
            const trimmed = name.trim();
            if (!trimmed) return;
            void (async () => {
              try {
                setState("saving");
                await persist({
                  name: trimmed,
                  scene: collabActive ? undefined : sceneRef.current ?? undefined,
                });
                setState("saved");
              } catch {
                setState("error");
              }
            })();
          }}
          readOnly={collab.readOnly}
        />
        <SaveIndicator
          state={state}
          compact
          liveState={collab.error ? null : collab.liveState}
          onRetry={() => save.current?.retry()}
          onSaveNow={() => save.current?.flush()}
        />
        <span className="tool-spacer" />
        <PresenceAvatars peers={collab.peers} fallbackEmail={meEmail} />
        <button
          type="button"
          className="tool-btn"
          aria-label={t("historyTitle")}
          aria-expanded={historyOpen}
          onClick={() => setHistoryOpen((v) => !v)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M3 12a9 9 0 109-9 9 9 0 00-6.7 3L3 8" />
            <path d="M3 3v5h5M12 7v5l3 2" />
          </svg>
          <span className="tool-btn-share-label">{t("historyTitle")}</span>
        </button>
        <ToolMenu
          label={t("exportMenu")}
          compactLabel
          icon={
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
            </svg>
          }
          items={[
            { key: "png", label: t("exportPng"), onSelect: () => exportBoard("png") },
            { key: "svg", label: t("exportSvg"), onSelect: () => exportBoard("svg") },
            { key: "excalidraw", label: t("exportExcalidraw"), onSelect: () => exportBoard("excalidraw") },
          ]}
        />
        <Link href={`/workspaces/${workspaceId}/auth`} className="tool-btn" title={t("share")}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
          </svg>
          <span className="tool-btn-share-label">{t("share")}</span>
        </Link>
        <button
          type="button"
          className="tool-btn"
          aria-label={t("lang")}
          onClick={() => setLang(lang === "en" ? "th" : "en")}
        >
          {t("lang")}
        </button>
        <Link href={`/workspaces/${workspaceId}/packages/new?board=${boardId}`} className="tool-btn tool-btn-primary">
          <span className="tool-wide-only">{t("reviewPackageShort")}</span>
          <span className="tool-narrow-only">{t("packageNav")}</span>
        </Link>
      </header>

      {conflict && (
        <div role="alert" className="tool-conflict">
          {t("conflictMsg")}
          <button type="button" className="tool-btn tool-btn-primary" onClick={() => location.reload()}>
            {t("reload")}
          </button>
        </div>
      )}

      {flash && (
        <p role={flash.kind === "err" ? "alert" : "status"} className={`tool-flash ${flash.kind}`}>
          {flash.text}
        </p>
      )}

      {historyOpen && (
        <HistoryPanel
          kind="board"
          resourceId={boardId}
          canEdit={!collab.readOnly && (role ? can(role, "edit") : true)}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      <div className="tool-stage">
        <aside className={`tool-panel${panelOpen ? " open" : ""}`} aria-label={t("toolBoardIndex")}>
          <header>
            {t("toolBoardIndex")}
            <button type="button" className="tool-icon-btn tool-panel-toggle" aria-label={t("toolCollapsePanel")} onClick={() => setPanelOpen(false)}>
              ‹
            </button>
          </header>
          <div className="tool-tabs" role="tablist">
            {(["frames", "layers", "reqs"] as PanelTab[]).map((tab) => (
              <button key={tab} type="button" role="tab" aria-selected={panelTab === tab} className={panelTab === tab ? "on" : ""} onClick={() => setPanelTab(tab)}>
                {tab === "frames" ? t("toolFrames") : tab === "layers" ? t("toolLayers") : t("toolReqs")}
              </button>
            ))}
          </div>
          <div className="tool-list">
            {live.length === 0 ? (
              <p className="px-3 py-2 text-muted">{t("toolNoObjects")}</p>
            ) : panelTab === "frames" ? (
              frames.length === 0 ? (
                <p className="px-3 py-2 text-muted">{t("toolNoFrames")}</p>
              ) : (
                frames.map((el) => (
                  <button key={String((el as { id: string }).id)} type="button" className="tool-layer" onClick={() => selectElement(String((el as { id: string }).id))}>
                    <span className="tool-dot" style={{ background: "#94A3B8" }} />
                    {layerLabel(el as Record<string, unknown>)}
                  </button>
                ))
              )
            ) : panelTab === "layers" ? (
              [...live].reverse().map((el) => {
                const id = String((el as { id: string }).id);
                const linked = !!(el as { customData?: { ref_label?: string } }).customData?.ref_label;
                return (
                  <button
                    key={id}
                    type="button"
                    className={`tool-layer${selectedIds.includes(id) ? " on" : ""}`}
                    onClick={() => selectElement(id)}
                  >
                    <span className="tool-dot" style={{ background: layerColor(el as Record<string, unknown>) }} />
                    {layerLabel(el as Record<string, unknown>)}
                    {linked ? <span className="tool-badge">{t("toolLinked")}</span> : null}
                  </button>
                );
              })
            ) : (
              (() => {
                const reqs = live.filter((e) => !!(e as { customData?: { ref_label?: string } }).customData?.ref_label);
                return reqs.length === 0 ? (
                  <p className="px-3 py-2 text-muted">{t("toolNoReqs")}</p>
                ) : (
                  reqs.map((el) => (
                    <button key={String((el as { id: string }).id)} type="button" className="tool-row" onClick={() => selectElement(String((el as { id: string }).id))}>
                      {(el as { customData?: { ref_label?: string } }).customData?.ref_label}
                      <span className="tool-badge">{t("toolOnBoard")}</span>
                    </button>
                  ))
                );
              })()
            )}
          </div>
        </aside>

        <div
          className={`tool-canvas-wrap${selected.length ? " has-props" : ""}`}
          data-testid="canvas"
          onContextMenu={(e) => {
            if (!selectedIds.length) return;
            e.preventDefault();
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            setMenu({ x: e.clientX - rect.left, y: e.clientY - rect.top });
          }}
          onClick={() => {
            setMenu(null);
            if (shapeOpen && !shapeActive) setShapeOpen(false);
          }}
        >
          <Canvas
            initial={board.scene}
            dark={dark}
            focusId={focusId}
            viewMode={collab.readOnly}
            isCollaborating={collabActive}
            collaborators={collaborators}
            onJump={(f) => setJump(f ? t("jumpedTo") : t("jumpMissing"))}
            onScene={onScene}
            onApi={(api) => {
              apiRef.current = api;
              (window as unknown as { __boardoraExcalidraw?: CanvasApi | null }).__boardoraExcalidraw = api;
            }}
            onPointerUpdate={(payload) => {
              if (!collab.provider || collab.readOnly) return;
              collab.provider.setAwarenessField("pointer", {
                x: payload.pointer.x,
                y: payload.pointer.y,
              });
            }}
            onSelectionChange={(ids) => {
              setSelectedIds((prev) => (prev.length === ids.length && prev.every((id, i) => id === ids[i]) ? prev : ids));
              if (collab.provider && !collab.readOnly) {
                collab.provider.setAwarenessField("selectedElementIds", ids);
              }
            }}
            onViewport={(v) => {
              setViewport((prev) => {
                if (
                  prev.zoom === v.zoom &&
                  prev.scrollX === v.scrollX &&
                  prev.scrollY === v.scrollY &&
                  prev.width === v.width &&
                  prev.height === v.height &&
                  prev.offsetLeft === v.offsetLeft &&
                  prev.offsetTop === v.offsetTop
                ) {
                  return prev;
                }
                return v;
              });
              setZoom((z) => (z === v.zoom ? z : v.zoom));
            }}
          />

          {linkedBadges.map((b) => (
            <span key={b.id} className="tool-linked-badge" style={{ left: b.x, top: b.y }}>
              {t("toolLinkedDot")} {b.label}
            </span>
          ))}

          <p className="tool-hint">{t("toolHint")}</p>
          {jump ? (
            <p role="status" className="sr-only">
              {jump}
            </p>
          ) : null}

          <nav className="tool-toolbar" aria-label={t("toolDrawingTools")}>
            <button type="button" className={`tool-icon-btn${tool === "selection" ? " active" : ""}`} data-tip={`${t("toolSelect")} · V`} aria-label={t("toolSelect")} onClick={() => applyTool("selection")}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M4 3l8 18 2-7 7-2L4 3z" /></svg>
            </button>
            <button type="button" className={`tool-icon-btn${tool === "hand" ? " active" : ""}`} data-tip={`${t("toolHand")} · H`} aria-label={t("toolHand")} onClick={() => applyTool("hand")}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 11V6a1 1 0 012 0v5M12 10V4a1 1 0 012 0v8M16 10V6a1 1 0 012 0v6M7 15c0 4 2 6 5 6s5-2 5-6v-4" /></svg>
            </button>
            <span className="tool-div" />
            <button type="button" className={`tool-icon-btn${tool === "sticky" ? " active" : ""}`} data-tip={`${t("toolSticky")} · S`} aria-label={t("toolSticky")} onClick={() => applyTool("sticky")}>
              <svg width="18" height="18" viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="16" rx="2" fill="#FFD23F" stroke="#0A0F1C" strokeWidth=".6" /><path d="M19 15l-5 5H8" fill="#F3C52A" stroke="#0A0F1C" strokeWidth=".6" /></svg>
            </button>
            <div className="tool-group">
              <button
                type="button"
                className={`tool-icon-btn${shapeActive ? " active" : ""}`}
                data-tip={`${t("toolShapes")} · R`}
                aria-label={t("toolShapes")}
                aria-expanded={shapeOpen}
                onClick={() => {
                  setShapeOpen((v) => !v);
                  applyTool(tool === "ellipse" || tool === "diamond" ? tool : "rectangle");
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="4" y="5" width="10" height="10" rx="1" /><circle cx="16" cy="16" r="4" /></svg>
              </button>
              {shapeOpen && (
                <div className="tool-flyout" aria-label={t("toolShapeOptions")}>
                  <button type="button" title={t("toolRect")} className={tool === "rectangle" ? "on" : ""} onClick={() => applyTool("rectangle")}>▭</button>
                  <button type="button" title={t("toolEllipse")} className={tool === "ellipse" ? "on" : ""} onClick={() => applyTool("ellipse")}>○</button>
                  <button type="button" title={t("toolDiamond")} className={tool === "diamond" ? "on" : ""} onClick={() => applyTool("diamond")}>◇</button>
                  <button type="button" title={t("toolTriangle")} onClick={() => applyTool("diamond")}>△</button>
                </div>
              )}
            </div>
            <button type="button" className={`tool-icon-btn${tool === "arrow" ? " active" : ""}`} data-tip={`${t("toolArrow")} · A`} aria-label={t("toolArrow")} onClick={() => applyTool("arrow")}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 19C8 10 14 8 20 8" /><path d="M15 5l5 3-4 4" /></svg>
            </button>
            <button type="button" className={`tool-icon-btn${tool === "text" ? " active" : ""}`} data-tip={`${t("toolText")} · T`} aria-label={t("toolText")} onClick={() => applyTool("text")}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 7V5h14v2M12 5v14M9 19h6" /></svg>
            </button>
            <button type="button" className={`tool-icon-btn${tool === "freedraw" ? " active" : ""}`} data-tip={`${t("toolPen")} · P`} aria-label={t("toolPen")} onClick={() => applyTool("freedraw")}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 20l4-1 11-11a2 2 0 00-3-3L5 16l-1 4z" /></svg>
            </button>
            <button type="button" className={`tool-icon-btn${tool === "image" ? " active" : ""}`} data-tip={`${t("toolImage")} · I`} aria-label={t("toolImage")} onClick={() => applyTool("image")}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M21 16l-5-5-7 7" /></svg>
            </button>
            <button type="button" className={`tool-icon-btn${tool === "frame" ? " active" : ""}`} data-tip={`${t("toolFrame")} · F`} aria-label={t("toolFrame")} onClick={() => applyTool("frame")}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 8h16M4 16h16M8 4v16M16 4v16" /></svg>
            </button>
          </nav>

          {selected.length > 0 && (
            <aside className="tool-props" aria-label={t("toolProps")}>
              <h3>{selLabel}</h3>
              <div className="grp" aria-label={t("toolFill")}>
                {["#ffffff", "#EAF3FF", "#FFD23F", "#0A0F1C"].map((c) => (
                  <button key={c} type="button" className="tool-swatch" style={{ background: c }} aria-label={c} onClick={() => updateSelected({ backgroundColor: c })} />
                ))}
              </div>
              <div className="grp" aria-label={t("toolStroke")}>
                {["#0066D6", "#0A0F1C", "#12805C"].map((c) => (
                  <button key={c} type="button" className="tool-swatch" style={{ background: c }} aria-label={c} onClick={() => updateSelected({ strokeColor: c })} />
                ))}
              </div>
              <label>
                {t("toolSize")}
                <select
                  defaultValue="2"
                  onChange={(e) => updateSelected({ strokeWidth: Number(e.target.value) })}
                >
                  <option value="1">{t("toolSizeSm")}</option>
                  <option value="2">{t("toolSizeMd")}</option>
                  <option value="4">{t("toolSizeLg")}</option>
                </select>
              </label>
              <label>{t("toolLinkReq")}</label>
              <button type="button" className="tool-link-row w-full" onClick={() => setPicker(true)}>
                {linkLabel || (selected[0] as { customData?: { ref_label?: string } })?.customData?.ref_label || t("toolPickLink")}
              </button>
              {selected.length === 1 && String((selected[0] as { backgroundColor?: string }).backgroundColor || "").toUpperCase() === "#FFD23F" ? (
                <p className="tool-props-hint">{t("toolNoteDocHint")}</p>
              ) : null}
              <div className="grp" style={{ marginTop: 8 }}>
                <button type="button" className="tool-btn" style={{ flex: 1 }} onClick={lockSelected}>
                  {t("toolLock")}
                </button>
                <button type="button" className="tool-btn" style={{ flex: 1 }} onClick={duplicateSelected}>
                  {t("toolDuplicate")}
                </button>
              </div>
            </aside>
          )}

          <div className="tool-zoombar" aria-label={t("toolZoomHistory")}>
            <button type="button" className="tool-icon-btn" aria-label={t("tbUndo")} onClick={() => sendKey(apiRef.current, "z", { ctrl: true })}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 110 12h-3" /></svg>
            </button>
            <button type="button" className="tool-icon-btn" aria-label={t("tbRedo")} onClick={() => sendKey(apiRef.current, "z", { ctrl: true, shift: true })}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 14l5-5-5-5" /><path d="M20 9H10a6 6 0 100 12h3" /></svg>
            </button>
            <button type="button" className="tool-icon-btn" aria-label={t("toolZoomOut")} onClick={() => setZoomValue(zoom / 1.2)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14" /></svg>
            </button>
            <span className="pct">{Math.round(zoom * 100)}%</span>
            <button type="button" className="tool-icon-btn" aria-label={t("toolZoomIn")} onClick={() => setZoomValue(zoom * 1.2)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14" /></svg>
            </button>
            <button
              type="button"
              className="tool-icon-btn"
              aria-label={t("toolFit")}
              onClick={() => apiRef.current?.scrollToContent(undefined, { fitToContent: true })}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
            </button>
          </div>

          <div className="tool-minimap" role="region" aria-label={t("toolMinimap")}>
            <svg width="180" height="112" viewBox={`${bounds.minX - 40} ${bounds.minY - 40} ${Math.max(200, bounds.maxX - bounds.minX + 80)} ${Math.max(120, bounds.maxY - bounds.minY + 80)}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
              {live.slice(0, 40).map((el) => {
                const e = el as { id: string; x: number; y: number; width: number; height: number; type?: string };
                if (e.type === "arrow" || e.type === "line") return null;
                return (
                  <rect
                    key={e.id}
                    x={e.x}
                    y={e.y}
                    width={Math.max(8, e.width || 20)}
                    height={Math.max(8, e.height || 20)}
                    fill={layerColor(el as Record<string, unknown>)}
                    opacity={0.7}
                    rx={2}
                  />
                );
              })}
            </svg>
            <div
              className="view"
              style={{
                left: `${Math.min(80, Math.max(5, ((-viewport.scrollX - bounds.minX) / Math.max(1, bounds.maxX - bounds.minX)) * 100))}%`,
                top: `${Math.min(80, Math.max(5, ((-viewport.scrollY - bounds.minY) / Math.max(1, bounds.maxY - bounds.minY)) * 100))}%`,
                width: "40%",
                height: "40%",
              }}
            />
          </div>

          {menu && selectedIds.length > 0 && (
            <div className="tool-menu" style={{ left: menu.x, top: menu.y }} role="menu">
              <button type="button" role="menuitem" onClick={bringToFront}>{t("toolBringFront")} <kbd>]</kbd></button>
              <button type="button" role="menuitem" onClick={sendToBack}>{t("toolSendBack")} <kbd>[</kbd></button>
              <div className="tool-div" />
              <button type="button" role="menuitem" onClick={() => { setPicker(true); setMenu(null); }}>{t("toolLinkReq")}</button>
              <button type="button" role="menuitem" onClick={() => { location.href = `/workspaces/${workspaceId}/packages/new?board=${boardId}`; }}>{t("toolAddToPackage")}</button>
              <div className="tool-div" />
              <button type="button" role="menuitem" onClick={() => { duplicateSelected(); setMenu(null); }}>{t("toolDuplicate")} <kbd>⌘D</kbd></button>
              <button type="button" role="menuitem" onClick={() => { lockSelected(); setMenu(null); }}>{t("toolLock")}</button>
              <button type="button" role="menuitem" onClick={deleteSelected}>{t("toolDelete")} <kbd>⌫</kbd></button>
            </div>
          )}

          {showEmpty && !emptyDismissed && (
            <div className="tool-empty" role="dialog" aria-labelledby="board-empty-title">
              <h1 id="board-empty-title">{t("toolStartBoard")}</h1>
              <p>{t("toolStartBoardHint")}</p>
              <div className="tool-templates">
                <button type="button" onClick={() => applyTemplate("blank")}>
                  <strong>{t("tplBlank")}</strong>
                  <span>{t("tplBlankHint")}</span>
                </button>
                <button type="button" onClick={() => applyTemplate("problem")}>
                  <strong>{t("tplProblem")}</strong>
                  <span>{t("tplProblemHint")}</span>
                </button>
                <button type="button" onClick={() => applyTemplate("flow")}>
                  <strong>{t("tplFlow")}</strong>
                  <span>{t("tplFlowHint")}</span>
                </button>
                <button type="button" onClick={() => applyTemplate("prd")}>
                  <strong>{t("tplPrd")}</strong>
                  <span>{t("tplPrdHint")}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <LinkPicker open={picker} workspaceId={workspaceId} hint={t("pickerNoteDocHint")} onClose={() => setPicker(false)} onPick={onPickLink} />
      <ConfirmDialog
        open={!!warnDelete}
        title={t("incomingWarn")}
        body={warnDelete?.objectId ?? ""}
        confirmLabel={t("deleteAnyway")}
        onConfirm={() => {
          if (warnDelete) save.current?.change(warnDelete.scene);
          setWarnDelete(null);
        }}
        onCancel={() => {
          setWarnDelete(null);
          location.reload();
        }}
      />
    </div>
  );
}
