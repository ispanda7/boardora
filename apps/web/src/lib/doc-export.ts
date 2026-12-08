/** TipTap JSON -> Markdown / HTML (simple recursive walkers; unknown nodes degrade to their text). */

type Mark = { type: string; attrs?: Record<string, unknown> | null };
type DNode = {
  type?: string;
  text?: string;
  marks?: Mark[];
  attrs?: Record<string, unknown> | null;
  content?: DNode[];
};

const kids = (n: DNode): DNode[] => n.content ?? [];

function safeUrl(u: unknown): string | null {
  if (typeof u !== "string") return null;
  const s = u.trim();
  if (!s) return null;
  if (/^(https?:|mailto:)/i.test(s) || s.startsWith("/") || s.startsWith("#")) return s;
  return null;
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// ---------- Markdown ----------

function mdInline(n: DNode): string {
  if (n.type === "hardBreak") return "  \n";
  if (n.type === "reference") return String(n.attrs?.label ?? "");
  if (n.type === "image") return mdImage(n);
  if (typeof n.text !== "string") return kids(n).map(mdInline).join("");
  let out = n.text;
  for (const m of n.marks ?? []) {
    if (m.type === "code") out = `\`${out}\``;
    else if (m.type === "bold") out = `**${out}**`;
    else if (m.type === "italic") out = `*${out}*`;
    else if (m.type === "strike") out = `~~${out}~~`;
    else if (m.type === "link") {
      const href = safeUrl(m.attrs?.href);
      if (href) out = `[${out}](${href})`;
    }
  }
  return out;
}

function mdImage(n: DNode): string {
  const src = safeUrl(n.attrs?.src);
  if (!src) return "";
  return `![${String(n.attrs?.alt ?? "")}](${src})`;
}

function prefixLines(s: string, prefix: string): string {
  return s
    .split("\n")
    .map((l) => (l.length ? prefix + l : l))
    .join("\n");
}

function mdList(n: DNode): string {
  const ordered = n.type === "orderedList";
  const task = n.type === "taskList";
  const start = typeof n.attrs?.start === "number" ? (n.attrs.start as number) : 1;
  return kids(n)
    .map((item, i) => {
      const marker = ordered ? `${start + i}. ` : task ? `- [${item.attrs?.checked ? "x" : " "}] ` : "- ";
      const parts = kids(item).map(mdBlock).filter((p) => p !== "");
      const [first = "", ...rest] = parts;
      const pad = " ".repeat(marker.length);
      const [firstLine = "", ...firstMore] = first.split("\n");
      let text = marker + firstLine + firstMore.map((l) => "\n" + (l ? pad + l : l)).join("");
      for (const r of rest) text += "\n" + prefixLines(r, pad);
      return text;
    })
    .join("\n");
}

function mdBlock(n: DNode): string {
  switch (n.type) {
    case "paragraph":
      return kids(n).map(mdInline).join("");
    case "heading": {
      const level = Math.min(6, Math.max(1, Number(n.attrs?.level) || 1));
      return `${"#".repeat(level)} ${kids(n).map(mdInline).join("")}`;
    }
    case "bulletList":
    case "orderedList":
    case "taskList":
      return mdList(n);
    case "codeBlock": {
      const lang = typeof n.attrs?.language === "string" ? n.attrs.language : "";
      const text = kids(n).map((c) => c.text ?? "").join("");
      return "```" + lang + "\n" + text + "\n```";
    }
    case "blockquote":
      return prefixLines(
        kids(n)
          .map(mdBlock)
          .join("\n\n"),
        "> ",
      ).replace(/^$/gm, ">");
    case "horizontalRule":
      return "---";
    case "image":
      return mdImage(n);
    case "listItem":
    case "taskItem":
      return kids(n).map(mdBlock).join("\n");
    default:
      return kids(n).length ? kids(n).map((c) => (c.type && c.text === undefined ? mdBlock(c) : mdInline(c))).join("") : mdInline(n);
  }
}

export function docToMarkdown(content: unknown): string {
  const root = (content ?? {}) as DNode;
  const blocks = kids(root).map(mdBlock).filter((b) => b !== "");
  return blocks.join("\n\n") + "\n";
}

// ---------- HTML ----------

function htmlInline(n: DNode): string {
  if (n.type === "hardBreak") return "<br>";
  if (n.type === "reference") return escapeHtml(String(n.attrs?.label ?? ""));
  if (n.type === "image") return htmlImage(n);
  if (typeof n.text !== "string") return kids(n).map(htmlInline).join("");
  let out = escapeHtml(n.text);
  for (const m of n.marks ?? []) {
    if (m.type === "code") out = `<code>${out}</code>`;
    else if (m.type === "bold") out = `<strong>${out}</strong>`;
    else if (m.type === "italic") out = `<em>${out}</em>`;
    else if (m.type === "strike") out = `<s>${out}</s>`;
    else if (m.type === "link") {
      const href = safeUrl(m.attrs?.href);
      if (href) out = `<a href="${escapeHtml(href)}">${out}</a>`;
    }
  }
  return out;
}

function htmlImage(n: DNode): string {
  const src = safeUrl(n.attrs?.src);
  if (!src) return "";
  return `<img src="${escapeHtml(src)}" alt="${escapeHtml(String(n.attrs?.alt ?? ""))}">`;
}

function htmlBlock(n: DNode): string {
  switch (n.type) {
    case "paragraph":
      return `<p>${kids(n).map(htmlInline).join("")}</p>`;
    case "heading": {
      const level = Math.min(6, Math.max(1, Number(n.attrs?.level) || 1));
      return `<h${level}>${kids(n).map(htmlInline).join("")}</h${level}>`;
    }
    case "bulletList":
      return `<ul>${kids(n).map(htmlBlock).join("")}</ul>`;
    case "orderedList": {
      const start = typeof n.attrs?.start === "number" && n.attrs.start !== 1 ? ` start="${n.attrs.start}"` : "";
      return `<ol${start}>${kids(n).map(htmlBlock).join("")}</ol>`;
    }
    case "taskList":
      return `<ul class="task-list">${kids(n).map(htmlBlock).join("")}</ul>`;
    case "listItem":
      return `<li>${kids(n).map(htmlBlock).join("")}</li>`;
    case "taskItem":
      return `<li><input type="checkbox" disabled${n.attrs?.checked ? " checked" : ""}> ${kids(n).map(htmlBlock).join("")}</li>`;
    case "codeBlock":
      return `<pre><code>${escapeHtml(kids(n).map((c) => c.text ?? "").join(""))}</code></pre>`;
    case "blockquote":
      return `<blockquote>${kids(n).map(htmlBlock).join("")}</blockquote>`;
    case "horizontalRule":
      return "<hr>";
    case "image":
      return htmlImage(n);
    default:
      return kids(n).map((c) => (c.type && c.text === undefined ? htmlBlock(c) : htmlInline(c))).join("");
  }
}

export function docToHtml(title: string, content: unknown): string {
  const root = (content ?? {}) as DNode;
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body>\n${kids(root)
    .map(htmlBlock)
    .join("\n")}\n</body></html>\n`;
}

/** Filesystem-safe base name for downloads. */
export function safeFilename(name: string, fallback = "export"): string {
  const s = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return s || fallback;
}
