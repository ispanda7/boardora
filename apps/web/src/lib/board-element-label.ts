/** Derive a human label for a board element used in object_refs / ref resolve. */

type El = {
  id?: string;
  type?: string;
  text?: string;
  originalText?: string;
  containerId?: string | null;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  boundElements?: Array<{ id: string; type: string }> | null;
  customData?: { ref_label?: string } | null;
  isDeleted?: boolean;
};

function textContent(el: El | undefined): string {
  if (!el || el.isDeleted) return "";
  const raw = typeof el.text === "string" && el.text ? el.text : typeof el.originalText === "string" ? el.originalText : "";
  return raw.replace(/\s+/g, " ").trim();
}

function isTextInside(container: El, text: El): boolean {
  const cx = Number(container.x) || 0;
  const cy = Number(container.y) || 0;
  const cw = Number(container.width) || 0;
  const ch = Number(container.height) || 0;
  if (cw <= 0 || ch <= 0) return false;
  const tx = Number(text.x) || 0;
  const ty = Number(text.y) || 0;
  return tx >= cx && ty >= cy && tx <= cx + cw && ty <= cy + ch;
}

/** Prefer customData.ref_label, else bound/contained text (heading line), else element type. */
export function boardElementLabel(el: El, all: readonly El[] = []): string {
  const fromCustom = el.customData?.ref_label?.trim();
  if (fromCustom) return fromCustom.slice(0, 120);

  const boundIds = new Set(
    (el.boundElements ?? []).filter((b) => b.type === "text").map((b) => b.id),
  );
  const contained = all
    .filter(
      (t) =>
        !t.isDeleted &&
        t.type === "text" &&
        (t.containerId === el.id ||
          (typeof t.id === "string" && boundIds.has(t.id)) ||
          (el.type !== "text" && isTextInside(el, t))),
    )
    .sort((a, b) => (Number(a.y) || 0) - (Number(b.y) || 0));

  for (const t of contained) {
    const line = textContent(t);
    if (line) return line.slice(0, 120);
  }

  const own = textContent(el);
  if (own) return own.slice(0, 120);

  return String(el.type ?? "element").slice(0, 120);
}
