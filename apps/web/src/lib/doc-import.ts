/** Basic Markdown -> TipTap JSON. Every block gets a fresh `object_id`. */
import type { JSONContent } from "@tiptap/react";
import { randomUUID } from "crypto";

type IdFn = () => string;
type Mark = { type: string; attrs?: Record<string, unknown> };

const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const HEADING_RE = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR_RE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const FENCE_RE = /^\s*(```|~~~)\s*([\w+-]*)\s*$/;
const IMAGE_RE = /^\s*!\[([^\]]*)\]\(([^)\s]+)\)\s*$/;

function safeUrl(u: string): string | null {
  const s = u.trim();
  return /^(https?:|mailto:)/i.test(s) || s.startsWith("/") || s.startsWith("#") ? s : null;
}

const INLINE_RE =
  /(`([^`]+)`)|(\*\*([^*]+)\*\*)|(__([^_]+)__)|(~~(.+?)~~)|(\[([^\]]+)\]\(([^)\s]+)\))|(\*([^*\s][^*]*)\*)|(\b_([^_]+)_\b)/;

function inline(text: string, marks: Mark[] = []): JSONContent[] {
  const out: JSONContent[] = [];
  const push = (t: string, extra: Mark[] = []) => {
    if (!t) return;
    const all = [...marks, ...extra];
    out.push(all.length ? { type: "text", text: t, marks: all } : { type: "text", text: t });
  };
  let rest = text;
  while (rest) {
    const m = INLINE_RE.exec(rest);
    if (!m) {
      push(rest);
      break;
    }
    push(rest.slice(0, m.index));
    if (m[1]) push(m[2]!, [{ type: "code" }]);
    else if (m[3]) out.push(...inline(m[4]!, [...marks, { type: "bold" }]));
    else if (m[5]) out.push(...inline(m[6]!, [...marks, { type: "bold" }]));
    else if (m[7]) out.push(...inline(m[8]!, [...marks, { type: "strike" }]));
    else if (m[9]) {
      const href = safeUrl(m[11]!);
      if (href) out.push(...inline(m[10]!, [...marks, { type: "link", attrs: { href } }]));
      else push(m[10]!);
    } else if (m[12]) out.push(...inline(m[13]!, [...marks, { type: "italic" }]));
    else if (m[14]) out.push(...inline(m[15]!, [...marks, { type: "italic" }]));
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}

export function markdownToDoc(markdown: string, newId: IdFn = randomUUID): JSONContent {
  const lines = markdown.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
  const para = (text: string): JSONContent => ({
    type: "paragraph",
    attrs: { object_id: newId() },
    content: inline(text),
  });

  function parseBlocks(ls: string[]): JSONContent[] {
    const blocks: JSONContent[] = [];
    let i = 0;

    function parseList(): JSONContent {
      const first = LIST_RE.exec(ls[i]!)!;
      const indent = first[1]!.length;
      const ordered = /\d/.test(first[2]!);
      const isTask = !ordered && /^\[[ xX]\]\s+/.test(first[3]!);
      const items: JSONContent[] = [];
      while (i < ls.length) {
        const m = LIST_RE.exec(ls[i]!);
        if (!m || m[1]!.length !== indent || /\d/.test(m[2]!) !== ordered) break;
        i++;
        let text = m[3]!;
        let checked = false;
        if (isTask) {
          const t = /^\[([ xX])\]\s+(.*)$/.exec(text);
          if (t) {
            checked = t[1] !== " ";
            text = t[2]!;
          }
        }
        const children: JSONContent[] = [para(text)];
        while (i < ls.length) {
          const n = LIST_RE.exec(ls[i]!);
          if (n && n[1]!.length > indent) children.push(parseList());
          else break;
        }
        items.push(
          isTask
            ? { type: "taskItem", attrs: { checked, object_id: newId() }, content: children }
            : { type: "listItem", attrs: { object_id: newId() }, content: children },
        );
      }
      return {
        type: isTask ? "taskList" : ordered ? "orderedList" : "bulletList",
        attrs: ordered ? { start: Number(/\d+/.exec(first[2]!)![0]), object_id: newId() } : { object_id: newId() },
        content: items,
      };
    }

    while (i < ls.length) {
      const line = ls[i]!;
      if (!line.trim()) {
        i++;
        continue;
      }
      const fence = FENCE_RE.exec(line);
      if (fence) {
        const buf: string[] = [];
        i++;
        while (i < ls.length && !ls[i]!.trim().startsWith(fence[1]!)) buf.push(ls[i++]!);
        i++; // closing fence
        const code = buf.join("\n");
        blocks.push({
          type: "codeBlock",
          attrs: { language: fence[2] || null, object_id: newId() },
          content: code ? [{ type: "text", text: code }] : undefined,
        });
        continue;
      }
      const h = HEADING_RE.exec(line);
      if (h) {
        blocks.push({
          type: "heading",
          attrs: { level: h[1]!.length, object_id: newId() },
          content: inline(h[2]!),
        });
        i++;
        continue;
      }
      if (HR_RE.test(line)) {
        blocks.push({ type: "horizontalRule" });
        i++;
        continue;
      }
      const img = IMAGE_RE.exec(line);
      if (img && safeUrl(img[2]!)) {
        blocks.push({ type: "image", attrs: { src: safeUrl(img[2]!), alt: img[1] || null, object_id: newId() } });
        i++;
        continue;
      }
      if (/^\s*>/.test(line)) {
        const buf: string[] = [];
        while (i < ls.length && /^\s*>/.test(ls[i]!)) buf.push(ls[i++]!.replace(/^\s*>\s?/, ""));
        blocks.push({ type: "blockquote", attrs: { object_id: newId() }, content: parseBlocks(buf) });
        continue;
      }
      if (LIST_RE.test(line)) {
        blocks.push(parseList());
        continue;
      }
      const buf: string[] = [];
      while (
        i < ls.length &&
        ls[i]!.trim() &&
        !HEADING_RE.test(ls[i]!) &&
        !FENCE_RE.test(ls[i]!) &&
        !LIST_RE.test(ls[i]!) &&
        !/^\s*>/.test(ls[i]!) &&
        !HR_RE.test(ls[i]!)
      ) {
        buf.push(ls[i++]!.trim());
      }
      if (!buf.length) {
        i++;
        continue;
      }
      blocks.push(para(buf.join(" ")));
    }
    return blocks;
  }

  const content = parseBlocks(lines);
  return { type: "doc", content: content.length ? content : [para("")] };
}

/** First `# Heading` text, used as the default title for imports. */
export function markdownTitle(markdown: string): string | null {
  const m = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/m.exec(markdown);
  return m ? m[1]!.replace(/[*_`~]/g, "").trim() || null : null;
}
