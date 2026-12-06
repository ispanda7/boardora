/** Extract outline headings and requirement/reference blocks from a TipTap JSON doc. */
import type { JSONContent } from "@tiptap/react";

export type OutlineHeading = { id: string; level: 1 | 2 | 3; text: string };
export type OutlineReq = {
  id: string;
  label: string;
  refType: "board" | "doc" | null;
  refId: string | null;
  broken?: boolean;
  onBoard?: boolean;
};

function textOf(n: JSONContent): string {
  if (n.text) return n.text;
  return (n.content ?? []).map(textOf).join("");
}

function walk(nodes: JSONContent[] | undefined, visit: (n: JSONContent) => void) {
  for (const n of nodes ?? []) {
    visit(n);
    walk(n.content, visit);
  }
}

export function extractOutline(doc: JSONContent | null | undefined): OutlineHeading[] {
  const out: OutlineHeading[] = [];
  for (const n of doc?.content ?? []) {
    if (n.type !== "heading") continue;
    const level = (n.attrs?.level === 1 || n.attrs?.level === 2 || n.attrs?.level === 3 ? n.attrs.level : 2) as 1 | 2 | 3;
    const id = typeof n.attrs?.object_id === "string" ? n.attrs.object_id : "";
    const text = textOf(n).trim() || `H${level}`;
    if (id) out.push({ id, level, text });
  }
  return out;
}

/** Reference nodes (and their parent block id) used as the Requirements list. */
export function extractRequirements(doc: JSONContent | null | undefined): OutlineReq[] {
  const out: OutlineReq[] = [];
  const seen = new Set<string>();
  let blockId: string | null = null;

  const visit = (n: JSONContent) => {
    const oid = n.attrs?.object_id;
    if (typeof oid === "string" && n.type && n.type !== "reference") blockId = oid;

    if (n.type === "reference") {
      const refId = typeof n.attrs?.ref_id === "string" ? n.attrs.ref_id : null;
      const refType = n.attrs?.ref_type === "board" || n.attrs?.ref_type === "doc" ? n.attrs.ref_type : null;
      const id = blockId ?? refId ?? `ref-${out.length}`;
      if (seen.has(id + ":" + (refId ?? ""))) return;
      seen.add(id + ":" + (refId ?? ""));
      out.push({
        id,
        label: refId ? `${refType ?? "ref"} · ${refId.slice(0, 8)}` : "Requirement",
        refType,
        refId,
        onBoard: refType === "board",
      });
    }
    for (const c of n.content ?? []) visit(c);
  };

  for (const n of doc?.content ?? []) visit(n);
  return out;
}

/** Collect every reference node for richer UI (label from surrounding text when possible). */
export function extractRequirementBlocks(doc: JSONContent | null | undefined): OutlineReq[] {
  const out: OutlineReq[] = [];
  for (const n of doc?.content ?? []) {
    let hasRef = false;
    let refType: "board" | "doc" | null = null;
    let refId: string | null = null;
    walk([n], (c) => {
      if (c.type === "reference") {
        hasRef = true;
        if (c.attrs?.ref_type === "board" || c.attrs?.ref_type === "doc") refType = c.attrs.ref_type;
        if (typeof c.attrs?.ref_id === "string") refId = c.attrs.ref_id;
      }
    });
    if (!hasRef) continue;
    const id = typeof n.attrs?.object_id === "string" ? n.attrs.object_id : refId ?? `b-${out.length}`;
    const plain = textOf(n).trim().replace(/\s+/g, " ").slice(0, 80);
    const label = plain || (refId ? String(refId).slice(0, 8) : "Requirement");
    out.push({ id, label, refType, refId, onBoard: refType === "board" });
  }
  return out.length ? out : extractRequirements(doc);
}
