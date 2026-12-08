/** Plain-text extraction for full-text search (boards.search_text / docs.search_text). */

const MAX_LEN = 20_000;

type DocNode = { type?: string; text?: string; attrs?: { label?: string | null }; content?: DocNode[] };

function clamp(s: string): string {
  const flat = s.replace(/\s+/g, " ").trim();
  return flat.length > MAX_LEN ? flat.slice(0, MAX_LEN) : flat;
}

/** Board name + text of every non-deleted element (text, frame names, labels). */
export function boardSearchText(
  name: string,
  scene: { elements?: readonly unknown[] } | null | undefined,
): string {
  const parts: string[] = [name];
  for (const raw of scene?.elements ?? []) {
    const el = raw as { isDeleted?: boolean; text?: unknown; name?: unknown; label?: unknown };
    if (!el || el.isDeleted) continue;
    if (typeof el.text === "string" && el.text.trim()) parts.push(el.text);
    else if (typeof el.name === "string" && el.name.trim()) parts.push(el.name);
  }
  return clamp(parts.join(" "));
}

function walkDoc(n: DocNode, out: string[]) {
  if (typeof n.text === "string") out.push(n.text);
  else if (n.type === "reference" && n.attrs?.label) out.push(String(n.attrs.label));
  for (const c of n.content ?? []) walkDoc(c, out);
  if (n.type && ["paragraph", "heading", "listItem", "taskItem", "codeBlock", "blockquote"].includes(n.type)) {
    out.push(" ");
  }
}

/** Doc title + all text in the TipTap JSON tree. */
export function docSearchText(title: string, content: unknown): string {
  const out: string[] = [title, " "];
  if (content && typeof content === "object") walkDoc(content as DocNode, out);
  return clamp(out.join(" "));
}

/** Escape LIKE/ILIKE wildcards in user input. */
export function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** ~80-char window around the first (case-insensitive) match; falls back to the start of the text. */
export function highlightSnippet(text: string | null | undefined, term: string, width = 80): string | null {
  if (!text) return null;
  const flat = text.replace(/\s+/g, " ").trim();
  if (!flat) return null;
  const idx = term ? flat.toLowerCase().indexOf(term.toLowerCase()) : -1;
  if (idx < 0) return flat.slice(0, width);
  const start = Math.max(0, idx - Math.floor((width - term.length) / 3));
  const end = Math.min(flat.length, start + width);
  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`;
}
