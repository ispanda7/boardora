/** Viewport projection matching Excalidraw's sceneCoordsToViewportCoords. */
export type ViewportZoom = number | { value: number };

export type ViewportState = {
  zoom: ViewportZoom;
  scrollX: number;
  scrollY: number;
  offsetLeft?: number;
  offsetTop?: number;
  width?: number;
  height?: number;
};

function zoomValue(zoom: ViewportZoom): number {
  return typeof zoom === "object" ? Number(zoom.value) || 1 : Number(zoom) || 1;
}

/** Scene → viewport coords (same math as @excalidraw/excalidraw sceneCoordsToViewportCoords). */
export function sceneCoordsToViewportCoords(
  { sceneX, sceneY }: { sceneX: number; sceneY: number },
  appState: ViewportState,
): { x: number; y: number } {
  const zoom = zoomValue(appState.zoom);
  return {
    x: (sceneX + appState.scrollX) * zoom + (appState.offsetLeft ?? 0),
    y: (sceneY + appState.scrollY) * zoom + (appState.offsetTop ?? 0),
  };
}

/** Badge near the bottom-left of an element's box (mockup placement). */
export function linkedBadgeViewportPos(
  el: { x: number; y: number; width?: number; height?: number },
  viewport: ViewportState,
): { x: number; y: number } {
  const h = Number(el.height) || 0;
  return sceneCoordsToViewportCoords(
    { sceneX: Number(el.x) + 12, sceneY: Number(el.y) + h - 10 },
    viewport,
  );
}
