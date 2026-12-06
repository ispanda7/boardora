/**
 * Object references (BRD-E2-S3). Text form is `[type:object_id]`, e.g. `[board:6f1c...]`.
 * object_id is a UUID, so the format is unambiguous and easy for the backend to validate.
 */
export const REF_TYPES = ["board", "doc"] as const;
export type RefType = (typeof REF_TYPES)[number];
export type Ref = { type: RefType; object_id: string };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const RE = new RegExp(String.raw`\[(${REF_TYPES.join("|")}):(${UUID})\]`, "gi");

export const formatRef = (r: Ref) => `[${r.type}:${r.object_id.toLowerCase()}]`;

/** Finds every reference in a text, in order, with its position. Anything that is not a well-formed token is left alone. */
export function parseRefs(text: string): Array<Ref & { index: number; length: number }> {
  return [...text.matchAll(RE)].map((m) => ({ type: m[1]!.toLowerCase() as RefType, object_id: m[2]!.toLowerCase(), index: m.index!, length: m[0].length }));
}

export type Target = { ref: Ref; label: string; href: string; /** what the target is called inside its container */ container: string };
export type Resolved = { status: "ok"; target: Target } | { status: "broken" };

/** Where a reference jumps to. `focus` carries the object_id so the target page can scroll to it and highlight it. */
export function hrefFor(workspaceId: string, containerType: RefType, containerId: string, objectId: string) {
  return `/workspaces/${workspaceId}/${containerType === "board" ? "boards" : "docs"}/${containerId}?focus=${objectId}`;
}

/** Simple, forgiving search: every word typed must appear somewhere in the label or container name. */
export function matchTargets<T extends { label: string; container: string }>(targets: readonly T[], q: string): T[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...targets];
  return targets.filter((t) => { const hay = (t.label + " " + t.container).toLowerCase(); return words.every((w) => hay.includes(w)); });
}
