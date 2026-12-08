/** Starter content for new docs. Every block carries a fresh `object_id` (so it is linkable immediately). */
import type { JSONContent } from "@tiptap/react";
import { uuid } from "./ids";

export const DOC_TEMPLATE_IDS = ["blank", "prd", "spec", "meeting"] as const;
export type DocTemplateId = (typeof DOC_TEMPLATE_IDS)[number];

export const isDocTemplateId = (v: unknown): v is DocTemplateId =>
  typeof v === "string" && (DOC_TEMPLATE_IDS as readonly string[]).includes(v);

type IdFn = () => string;

function builders(newId: IdFn) {
  const txt = (text: string): JSONContent[] => (text ? [{ type: "text", text }] : []);
  const heading = (level: number, text: string): JSONContent => ({
    type: "heading",
    attrs: { level, object_id: newId() },
    content: txt(text),
  });
  const p = (text = ""): JSONContent => ({ type: "paragraph", attrs: { object_id: newId() }, content: txt(text) });
  const bullets = (items: string[]): JSONContent => ({
    type: "bulletList",
    attrs: { object_id: newId() },
    content: items.map((t) => ({ type: "listItem", attrs: { object_id: newId() }, content: [p(t)] })),
  });
  const tasks = (items: string[]): JSONContent => ({
    type: "taskList",
    attrs: { object_id: newId() },
    content: items.map((t) => ({
      type: "taskItem",
      attrs: { checked: false, object_id: newId() },
      content: [p(t)],
    })),
  });
  return { heading, p, bullets, tasks };
}

export function docTemplate(id: DocTemplateId, newId: IdFn = uuid): { title: string; content: JSONContent } {
  const { heading, p, bullets, tasks } = builders(newId);
  switch (id) {
    case "prd":
      return {
        title: "Product requirements",
        content: {
          type: "doc",
          content: [
            heading(1, "Goal"),
            p("What problem are we solving, and for whom?"),
            heading(2, "Background"),
            p(),
            heading(2, "Requirements"),
            tasks(["AC-01 ", "AC-02 "]),
            heading(2, "Out of scope"),
            bullets([""]),
            heading(2, "Open questions"),
            bullets([""]),
          ],
        },
      };
    case "spec":
      return {
        title: "Technical spec",
        content: {
          type: "doc",
          content: [
            heading(1, "Overview"),
            p("One-paragraph summary of the change."),
            heading(2, "Design"),
            p(),
            heading(2, "API / data model"),
            p(),
            heading(2, "Risks and alternatives"),
            bullets([""]),
            heading(2, "Rollout"),
            tasks(["Implementation", "Tests", "Docs"]),
          ],
        },
      };
    case "meeting":
      return {
        title: "Meeting notes",
        content: {
          type: "doc",
          content: [
            heading(1, "Meeting notes"),
            p("Date: "),
            p("Attendees: "),
            heading(2, "Agenda"),
            bullets([""]),
            heading(2, "Decisions"),
            bullets([""]),
            heading(2, "Action items"),
            tasks([""]),
          ],
        },
      };
    case "blank":
    default:
      return { title: "Untitled", content: { type: "doc", content: [p()] } };
  }
}
