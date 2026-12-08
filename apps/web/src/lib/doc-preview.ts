/** Plain-text preview of TipTap JSON for the history panel (read-only, no editor needed). */

export type PreviewBlock = { kind: "heading" | "text" | "item" | "quote" | "code" | "table-row"; level?: number; text: string };

type Node = { type?: string; text?: string; attrs?: { level?: number; label?: string | null }; content?: Node[] };

function inline(n: Node): string {
  if (typeof n.text === "string") return n.text;
  if (n.type === "reference") return n.attrs?.label ? `[${n.attrs.label}]` : "[link]";
  if (n.type === "hardBreak") return " ";
  if (n.type === "image") return "[image]";
  return (n.content ?? []).map(inline).join("");
}

function walk(n: Node, out: PreviewBlock[]): void {
  switch (n.type) {
    case "heading":
      out.push({ kind: "heading", level: n.attrs?.level ?? 2, text: inline(n) });
      return;
    case "paragraph": {
      const text = inline(n);
      if (text.trim()) out.push({ kind: "text", text });
      return;
    }
    case "codeBlock":
      out.push({ kind: "code", text: inline(n) });
      return;
    case "listItem":
    case "taskItem": {
      const text = (n.content ?? []).map((c) => (c.type === "paragraph" ? inline(c) : "")).join(" ").trim();
      if (text) out.push({ kind: "item", text });
      for (const c of n.content ?? []) if (c.type !== "paragraph") walk(c, out);
      return;
    }
    case "blockquote": {
      const text = (n.content ?? []).map(inline).join(" ").trim();
      if (text) out.push({ kind: "quote", text });
      return;
    }
    case "tableRow": {
      const cells = (n.content ?? []).map((c) => inline(c).trim() || "—");
      if (cells.length) out.push({ kind: "table-row", text: cells.join(" | ") });
      return;
    }
    default:
      for (const c of n.content ?? []) walk(c, out);
  }
}

/** Flat list of readable blocks. Capped so a huge doc cannot flood the panel. */
export function docPreviewBlocks(content: unknown, max = 80): PreviewBlock[] {
  const out: PreviewBlock[] = [];
  if (content && typeof content === "object") walk(content as Node, out);
  return out.slice(0, max);
}

/** Number of non-deleted elements in a board scene. */
export function liveElementCount(elements: readonly unknown[] | undefined): number {
  return (elements ?? []).filter((e) => !(e as { isDeleted?: boolean } | null)?.isDeleted).length;
}
