/** Lightweight SVG preview from Excalidraw-like element bounds/colors. */

export type ThumbEl = {
  type?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  backgroundColor?: string;
  strokeColor?: string;
  isDeleted?: boolean;
  angle?: number;
};

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

export function boardThumbnailSvg(
  elements: readonly ThumbEl[],
  opts?: { width?: number; height?: number },
): string {
  const w = opts?.width ?? 160;
  const h = opts?.height ?? 96;
  const live = elements.filter((e) => !e.isDeleted && e.type !== "text" && typeof e.width === "number" && (e.width as number) > 0);
  if (!live.length) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-hidden="true"><rect width="100%" height="100%" fill="#F6F8FB"/><rect x="24" y="28" width="112" height="40" rx="6" fill="#EAF3FF" stroke="#7EB8FF"/></svg>`;
  }
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const e of live) {
    const x = Number(e.x) || 0;
    const y = Number(e.y) || 0;
    const ew = Number(e.width) || 0;
    const eh = Number(e.height) || 0;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + ew);
    maxY = Math.max(maxY, y + eh);
  }
  const pad = 16;
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const scale = Math.min((w - pad * 2) / bw, (h - pad * 2) / bh);
  const ox = (w - bw * scale) / 2 - minX * scale;
  const oy = (h - bh * scale) / 2 - minY * scale;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-hidden="true">`,
    `<rect width="100%" height="100%" fill="#F6F8FB"/>`,
  ];
  for (const e of live) {
    const x = (Number(e.x) || 0) * scale + ox;
    const y = (Number(e.y) || 0) * scale + oy;
    const ew = Math.max(2, (Number(e.width) || 0) * scale);
    const eh = Math.max(2, (Number(e.height) || 0) * scale);
    const fill = esc(e.backgroundColor && e.backgroundColor !== "transparent" ? e.backgroundColor : "#ffffff");
    const stroke = esc(e.strokeColor || "#0A0F1C");
    if (e.type === "ellipse") {
      parts.push(
        `<ellipse cx="${(x + ew / 2).toFixed(1)}" cy="${(y + eh / 2).toFixed(1)}" rx="${(ew / 2).toFixed(1)}" ry="${(eh / 2).toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`,
      );
    } else if (e.type === "arrow" || e.type === "line") {
      parts.push(
        `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x + ew).toFixed(1)}" y2="${(y + eh).toFixed(1)}" stroke="${stroke}" stroke-width="1.5"/>`,
      );
    } else {
      parts.push(
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${ew.toFixed(1)}" height="${eh.toFixed(1)}" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`,
      );
    }
  }
  parts.push("</svg>");
  return parts.join("");
}

export function docSnippetLines(text: string, max = 4): string[] {
  const lines = text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean);
  if (!lines.length) return [];
  return lines.slice(0, max).map((l) => (l.length > 48 ? l.slice(0, 45) + "…" : l));
}
