import { Extension, type Editor } from "@tiptap/react";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Plugin, PluginKey } from "@tiptap/pm/state";

const jumpKey = new PluginKey<string | null>("blockJump");
const BLOCKS = ["paragraph", "heading", "bulletList", "orderedList", "taskList", "codeBlock", "blockquote", "image", "listItem", "taskItem"];

/**
 * Gives every block an `object_id` (UUID) so boards and docs can link to it (BRD-E2-S2/S3).
 * Splitting a paragraph or pasting copies attributes, so duplicates are re-minted: one id, one block.
 */
export const BlockIds = Extension.create({
  name: "blockIds",
  addGlobalAttributes() {
    return [{
      types: BLOCKS,
      attributes: {
        object_id: {
          default: null,
          parseHTML: (el: HTMLElement) => el.getAttribute("data-object-id"),
          renderHTML: (attrs: Record<string, unknown>) => (attrs.object_id ? { "data-object-id": attrs.object_id as string } : {}),
        },
      },
    }];
  },
  addProseMirrorPlugins() {
    return [
    // Highlight is a ProseMirror decoration, not a hand-added class: the editor would wipe a class it did not put there.
    new Plugin<string | null>({
      key: jumpKey,
      state: { init: () => null, apply: (tr, v) => (tr.getMeta(jumpKey) !== undefined ? (tr.getMeta(jumpKey) as string | null) : v) },
      props: {
        decorations(state) {
          const id = jumpKey.getState(state);
          if (!id) return null;
          const decos: Decoration[] = [];
          state.doc.descendants((node, pos) => { if (node.attrs.object_id === id) decos.push(Decoration.node(pos, pos + node.nodeSize, { class: "jump-highlight" })); });
          return DecorationSet.create(state.doc, decos);
        },
      },
    }),
    new Plugin({
      key: new PluginKey("blockIds"),
      appendTransaction: (trs, _old, state) => {
        if (!trs.some((t) => t.docChanged) && state.doc.eq(_old.doc)) return null;
        const seen = new Set<string>();
        const tr = state.tr;
        let changed = false;
        state.doc.descendants((node, pos) => {
          if (!BLOCKS.includes(node.type.name)) return;
          const cur = node.attrs.object_id as string | null;
          if (cur && !seen.has(cur)) { seen.add(cur); return; }
          const id = crypto.randomUUID();
          seen.add(id);
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, object_id: id });
          changed = true;
        });
        return changed ? tr.setMeta("addToHistory", false) : null;
      },
    }),
    ];
  },
});

/** Scrolls the block with this object_id into view and highlights it for ~2.5 s. Returns false when it is gone. */
export function jumpToBlock(editor: Editor, id: string, smooth: boolean): boolean {
  let found = -1;
  editor.state.doc.descendants((node, pos) => { if (found < 0 && node.attrs.object_id === id) found = pos; });
  if (found < 0) return false;
  const dom = editor.view.nodeDOM(found) as HTMLElement | null;
  dom?.scrollIntoView({ block: "center", behavior: smooth ? "smooth" : "auto" });
  editor.view.dispatch(editor.state.tr.setMeta(jumpKey, id).setMeta("addToHistory", false));
  setTimeout(() => { if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(jumpKey, null).setMeta("addToHistory", false)); }, 2500);
  return true;
}
