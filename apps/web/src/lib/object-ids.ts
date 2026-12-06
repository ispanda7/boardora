/**
 * Every board element carries a stable object_id (UUID) so docs can link to it (BRD-E2-S1/S3).
 * Excalidraw owns element `id`, which it can regenerate on duplicate/paste, so we keep ours in `customData`.
 * Duplicated elements must get a NEW object_id: two elements sharing one would make a link ambiguous.
 */
export type ElementLike = { id: string; isDeleted?: boolean; customData?: Record<string, unknown> | undefined };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isObjectId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const objectIdOf = (e: ElementLike): string | null => (isObjectId(e.customData?.object_id) ? (e.customData!.object_id as string) : null);

/**
 * Returns the same array when nothing needs fixing (cheap to call on every change), else a copy with
 * missing or duplicated object_ids replaced. Deleted elements keep their id so links to them can show "deleted".
 */
export function ensureObjectIds<T extends ElementLike>(elements: readonly T[], newId: () => string = () => crypto.randomUUID()): readonly T[] {
  const seen = new Set<string>();
  let changed = false;
  const out = elements.map((e) => {
    const cur = objectIdOf(e);
    if (cur && !seen.has(cur)) { seen.add(cur); return e; }
    if (e.isDeleted && !cur) return e;
    let id = newId();
    while (seen.has(id)) id = newId();
    seen.add(id);
    changed = true;
    return { ...e, customData: { ...(e.customData ?? {}), object_id: id } };
  });
  return changed ? out : elements;
}
