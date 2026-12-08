/** Normalise an uploaded board: Boardora `{ name?, scene }` or an `.excalidraw` file `{ type, elements, appState }`. */
import type { BoardScene } from "./boards";
import { ensureObjectIds } from "./object-ids";

export const MAX_IMPORT_ELEMENTS = 20_000;

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

export function normalizeImportedBoard(
  body: unknown,
  newId?: () => string,
): { name?: string; scene: BoardScene } | null {
  if (!isRecord(body)) return null;
  const src = isRecord(body.scene) ? body.scene : body;
  const elements = src.elements;
  if (!Array.isArray(elements) || elements.length > MAX_IMPORT_ELEMENTS) return null;
  const clean: Record<string, unknown>[] = [];
  for (const el of elements) {
    if (!isRecord(el) || typeof el.id !== "string" || typeof el.type !== "string") return null;
    // Always mint fresh object_ids: object_refs are unique per workspace, so a re-imported copy must not
    // steal the refs of the original board.
    const cd = isRecord(el.customData) ? { ...el.customData } : undefined;
    if (cd) delete cd.object_id;
    clean.push(cd ? { ...el, customData: cd } : el);
  }
  const appState: Record<string, unknown> = {};
  if (isRecord(src.appState) && typeof src.appState.viewBackgroundColor === "string") {
    appState.viewBackgroundColor = src.appState.viewBackgroundColor;
  }
  const scene: BoardScene = {
    elements: ensureObjectIds(clean as { id: string }[], newId) as unknown as readonly Record<string, unknown>[],
    appState: Object.keys(appState).length ? appState : { viewBackgroundColor: "#F7F8FA" },
  };
  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 80) : undefined;
  return { name, scene };
}
