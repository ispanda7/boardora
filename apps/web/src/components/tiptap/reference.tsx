"use client";
import { mergeAttributes, Node, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";
import { refApi } from "@/lib/refs-api";
import { formatRef, REF_TYPES, type RefType, type Resolved } from "@/lib/references";

type Options = { workspaceId: string };

function RefChip({ node, extension }: NodeViewProps) {
  const { t } = useT();
  const router = useRouter();
  const id = node.attrs.ref_id as string;
  const type = node.attrs.ref_type as RefType;
  const [res, setRes] = useState<Resolved | null>(null);
  useEffect(() => {
    let live = true;
    refApi.resolve((extension.options as Options).workspaceId, [id]).then((r) => live && setRes(r[id] ?? { status: "broken" }));
    return () => { live = false; };
  }, [id, extension.options]);

  if (res?.status === "broken") {
    return (
      <NodeViewWrapper as="span" contentEditable={false} data-ref-type={type} data-ref-id={id} className="tool-req broken">
        <header>
          <span aria-hidden>⚠</span> {t("refBroken")}
          <span className="sr-only">. {t("refBrokenHelp")}</span>
        </header>
        <span style={{ display: "block" }} title={t("refBrokenHelp")}>{t("refBrokenHelp")}</span>
      </NodeViewWrapper>
    );
  }
  const label = res?.status === "ok" ? res.target.label : "…";
  const container = res?.status === "ok" ? res.target.container : "";
  const onBoard = type === "board" && res?.status === "ok";
  return (
    <NodeViewWrapper as="span" contentEditable={false} data-ref-type={type} data-ref-id={id} className="tool-req">
      <header>
        <a
          href={res?.status === "ok" ? res.target.href : undefined}
          aria-label={t("refJump", { label: `${label}${container ? ` (${container})` : ""}` })}
          onClick={(e) => { if (res?.status === "ok") { e.preventDefault(); router.push(res.target.href); } }}
          className="text-inherit no-underline"
        >
          {label}
        </a>
        {onBoard ? <span className="tool-badge">{t("toolOnBoardJump")}</span> : null}
        {container && !onBoard ? <span className="tool-badge">{container}</span> : null}
      </header>
      {container && onBoard ? (
        <span style={{ display: "block", color: "var(--sn-text-muted)", fontSize: 13 }}>{container}</span>
      ) : null}
    </NodeViewWrapper>
  );
}

export const Reference = Node.create<Options>({
  name: "reference",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addOptions: () => ({ workspaceId: "" }),
  addAttributes() {
    return {
      ref_type: { default: "board", parseHTML: (el: HTMLElement) => el.getAttribute("data-ref-type") },
      ref_id: { default: null, parseHTML: (el: HTMLElement) => el.getAttribute("data-ref-id") },
    };
  },
  parseHTML() { return [{ tag: "span[data-ref-type][data-ref-id]" }]; },
  renderHTML({ HTMLAttributes }) {
    const a = HTMLAttributes as Record<string, string>;
    return ["span", mergeAttributes({ "data-ref-type": a.ref_type ?? "", "data-ref-id": a.ref_id ?? "" }), `[${a.ref_type}:${a.ref_id}]`];
  },
  // Plain-text / Markdown form that Builder's serializer and the S3-1 validator read.
  renderText: ({ node }) => (REF_TYPES.includes(node.attrs.ref_type) ? formatRef({ type: node.attrs.ref_type, object_id: node.attrs.ref_id }) : ""),
  addNodeView() { return ReactNodeViewRenderer(RefChip); },
});
