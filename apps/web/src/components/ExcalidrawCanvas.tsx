"use client";
import "@excalidraw/excalidraw/index.css";
import { Excalidraw } from "@excalidraw/excalidraw";
import type { Collaborator, ExcalidrawImperativeAPI, SocketId } from "@excalidraw/excalidraw/types";
import type { BoardScene } from "@/lib/boards";
import { ensureObjectIds } from "@/lib/object-ids";
import { useEffect, useRef } from "react";

export type CanvasApi = ExcalidrawImperativeAPI;

export type ViewportInfo = {
  zoom: number;
  scrollX: number;
  scrollY: number;
  width: number;
  height: number;
  offsetLeft: number;
  offsetTop: number;
};

type Props = {
  initial: BoardScene;
  onScene: (s: BoardScene) => void;
  dark: boolean;
  focusId?: string | null;
  onJump?: (found: boolean) => void;
  onApi?: (api: CanvasApi | null) => void;
  viewMode?: boolean;
  onSelectionChange?: (selectedIds: string[]) => void;
  onViewport?: (v: ViewportInfo) => void;
  collaborators?: Map<SocketId, Collaborator>;
  isCollaborating?: boolean;
  onPointerUpdate?: (payload: {
    pointer: { x: number; y: number; tool: "pointer" | "laser" };
    button: "down" | "up";
  }) => void;
};

/** Thin wrapper so the rest of the app never imports Excalidraw directly (it is large and browser-only). */
export default function ExcalidrawCanvas({
  initial,
  onScene,
  dark,
  focusId,
  onJump,
  onApi,
  viewMode = false,
  onSelectionChange,
  onViewport,
  collaborators,
  isCollaborating = false,
  onPointerUpdate,
}: Props) {
  const last = useRef<string | null>(null);
  const jumped = useRef(false);
  const fitted = useRef(false);
  const userPanned = useRef(false);
  const fitScrollRef = useRef<{ x: number; y: number } | null>(null);
  const apiRef = useRef<CanvasApi | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const onApiRef = useRef(onApi);
  const onSelRef = useRef(onSelectionChange);
  const onVpRef = useRef(onViewport);
  const onPtrRef = useRef(onPointerUpdate);
  const selKeyRef = useRef("");
  const vpKeyRef = useRef("");
  onApiRef.current = onApi;
  onSelRef.current = onSelectionChange;
  onVpRef.current = onViewport;
  onPtrRef.current = onPointerUpdate;

  useEffect(() => () => onApiRef.current?.(null), []);

  useEffect(() => {
    const api = apiRef.current;
    if (!api || !collaborators) return;
    api.updateScene({ collaborators } as never);
  }, [collaborators]);

  const bg =
    (initial.appState?.viewBackgroundColor as string) === "transparent"
      ? "transparent"
      : "transparent";

  return (
    <div ref={wrapRef} style={{ width: "100%", height: "100%", minHeight: 0 }}>
    <Excalidraw
      excalidrawAPI={(api) => {
        if (apiRef.current !== api) {
          apiRef.current = api;
          onApiRef.current?.(api);
          const fit = () => {
            if (fitted.current || userPanned.current || focusId) return;
            const els = api.getSceneElements().filter((e) => !e.isDeleted);
            // Empty boards keep the templates dialog framing; do not auto-fit.
            if (!els.length) return;
            api.scrollToContent(els, { fitToViewport: true, viewportZoomFactor: 0.9, animate: false });
            const st = api.getAppState();
            fitScrollRef.current = { x: st.scrollX, y: st.scrollY };
            fitted.current = true;
          };
          if (viewMode || !focusId) {
            fit();
            setTimeout(fit, 250);
          }
        }
        if (!focusId || jumped.current) return;
        jumped.current = true;
        let tries = 0;
        const look = () => {
          const el = api.getSceneElements().find((e) => e.customData?.object_id === focusId && !e.isDeleted);
          if (el) {
            api.updateScene({ appState: { selectedElementIds: { [el.id]: true } } as never });
            api.scrollToContent(el, { animate: !matchMedia("(prefers-reduced-motion: reduce)").matches, fitToViewport: false });
            onJump?.(true);
          } else if (++tries < 20) setTimeout(look, 100);
          else onJump?.(false);
        };
        look();
      }}
      initialData={{
        elements: initial.elements as never,
        appState: {
          ...(initial.appState ?? {}),
          collaborators: new Map(),
          gridModeEnabled: false,
          viewBackgroundColor: bg,
        } as never,
      }}
      theme={dark ? "dark" : "light"}
      viewModeEnabled={viewMode}
      isCollaborating={isCollaborating}
      zenModeEnabled
      gridModeEnabled={false}
      objectsSnapModeEnabled
      UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, export: false, toggleTheme: false } }}
      renderTopRightUI={() => null}
      onPointerUpdate={(payload) => onPtrRef.current?.(payload)}
      onChange={(elements, appState) => {
        const selected = Object.keys(appState.selectedElementIds ?? {}).filter((id) => appState.selectedElementIds[id]);
        const selKey = selected.join(",");
        if (selKey !== selKeyRef.current) {
          selKeyRef.current = selKey;
          onSelRef.current?.(selected);
        }
        const zoom = typeof appState.zoom === "object" ? appState.zoom.value : Number(appState.zoom) || 1;
        if (fitted.current && fitScrollRef.current && !userPanned.current) {
          const dx = Math.abs(appState.scrollX - fitScrollRef.current.x);
          const dy = Math.abs(appState.scrollY - fitScrollRef.current.y);
          if (dx > 2 || dy > 2) userPanned.current = true;
        }
        const vp: ViewportInfo = {
          zoom,
          scrollX: appState.scrollX,
          scrollY: appState.scrollY,
          width: appState.width,
          height: appState.height,
          offsetLeft: (() => {
            const wrap = wrapRef.current;
            const inner = wrap?.querySelector(".excalidraw") as HTMLElement | null;
            if (!wrap || !inner) return 0;
            return inner.getBoundingClientRect().left - wrap.getBoundingClientRect().left;
          })(),
          offsetTop: (() => {
            const wrap = wrapRef.current;
            const inner = wrap?.querySelector(".excalidraw") as HTMLElement | null;
            if (!wrap || !inner) return 0;
            return inner.getBoundingClientRect().top - wrap.getBoundingClientRect().top;
          })(),
        };
        const vpKey = [
          Math.round(zoom * 1000),
          Math.round(vp.scrollX),
          Math.round(vp.scrollY),
          Math.round(vp.width),
          Math.round(vp.height),
          Math.round(vp.offsetLeft),
          Math.round(vp.offsetTop),
        ].join("|");
        if (vpKey !== vpKeyRef.current) {
          vpKeyRef.current = vpKey;
          onVpRef.current?.(vp);
        }

        const sig =
          elements.map((e) => e.id + ":" + e.version + ":" + e.isDeleted).join(",") +
          "|" +
          appState.viewBackgroundColor;
        if (last.current === null) {
          last.current = sig;
          return;
        }
        if (sig === last.current) return;
        last.current = sig;
        if (viewMode) return;
        const fixed = ensureObjectIds(elements as never) as unknown as Record<string, unknown>[];
        onScene({ elements: fixed, appState: { viewBackgroundColor: "transparent" } });
      }}
    />
    </div>
  );
}
