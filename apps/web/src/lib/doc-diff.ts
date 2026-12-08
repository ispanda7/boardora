/** Block-level diff of two TipTap JSON documents, keyed by block `object_id`. */

type DNode = { type?: string; text?: string; attrs?: Record<string, unknown> | null; content?: DNode[] };

export type DocDiff = {
  added: { id: string; text: string }[];
  removed: { id: string; text: string }[];
  changed: { id: string; from: string; to: string }[];
};

const BLOCKS = new Set(["paragraph", "heading", "codeBlock", "blockquote", "taskItem", "listItem", "image"]);

function ownText(n: DNode): string {
  if (typeof n.text === "string") return n.text;
  if (n.type === "image") return "[image]";
  if (n.type === "reference") return n.attrs?.label ? String(n.attrs.label) : "";
  // Nested blocks that carry their own object_id are reported separately.
  return (n.content ?? [])
    .filter((c) => !(c.type && BLOCKS.has(c.type) && c.attrs?.object_id))
    .map(ownText)
    .join("");
}

/** Ordered `object_id -> text` for every identified block that has text (or is an image). */
export function docBlocks(doc: unknown): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (n: DNode) => {
    const id = n.attrs?.object_id;
    if (n.type && BLOCKS.has(n.type) && typeof id === "string" && id && !out.has(id)) {
      const text = ownText(n).replace(/\s+/g, " ").trim();
      if (text) out.set(id, text);
    }
    for (const c of n.content ?? []) walk(c);
  };
  if (doc && typeof doc === "object") walk(doc as DNode);
  return out;
}

/** `a` = older, `b` = newer. */
export function diffDocs(a: unknown, b: unknown): DocDiff {
  const A = docBlocks(a);
  const B = docBlocks(b);
  const diff: DocDiff = { added: [], removed: [], changed: [] };
  for (const [id, text] of B) {
    const before = A.get(id);
    if (before === undefined) diff.added.push({ id, text });
    else if (before !== text) diff.changed.push({ id, from: before, to: text });
  }
  for (const [id, text] of A) if (!B.has(id)) diff.removed.push({ id, text });
  return diff;
}
