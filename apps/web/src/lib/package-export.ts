import type { PackageExport } from "./server/packages";

/** Markdown summary of a package (no board/doc bodies). */
export function packageToMarkdown(p: Pick<PackageExport, "id" | "name" | "content_hash" | "manifest" | "items">): string {
  const cell = (s: string | null | undefined) => (s ?? "").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
  const lines: string[] = [];
  lines.push(`# ${p.name}`, "");
  lines.push(`- Package: \`${p.id}\``);
  lines.push(`- Content hash: \`${p.content_hash}\``);
  lines.push(`- Workspace: \`${p.manifest.workspace_id}\``, "");

  lines.push("## Items", "");
  if (!p.items.length) lines.push("_No items._");
  for (const it of p.items) {
    const drift = it.current_revision !== null && it.current_revision !== it.revision ? ` (now at r${it.current_revision})` : "";
    lines.push(`- **${cell(it.name)}** (${it.type}) revision ${it.revision}${drift}`);
  }
  lines.push("");

  lines.push("## Acceptance criteria", "");
  if (!p.manifest.criteria.length) lines.push("_No criteria._");
  for (const c of p.manifest.criteria) lines.push(`- ${cell(c.id)}: ${cell(c.text)}`);
  lines.push("");

  lines.push("## Objects", "");
  if (!p.manifest.objects.length) {
    lines.push("_No linked objects._");
  } else {
    lines.push("| Object | Kind | Label |", "| --- | --- | --- |");
    for (const o of p.manifest.objects) lines.push(`| \`${o.object_id}\` | ${o.kind} | ${cell(o.label)} |`);
  }
  lines.push("");
  return lines.join("\n");
}
