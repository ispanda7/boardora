import { describe, expect, it } from "vitest";
import { docToHtml, docToMarkdown, safeFilename } from "./doc-export";
import { markdownTitle, markdownToDoc } from "./doc-import";

let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

describe("docToMarkdown", () => {
  it("renders headings, marks, lists, tasks, code and quotes", () => {
    const md = docToMarkdown({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Title" }] },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Hello " },
            { type: "text", text: "bold", marks: [{ type: "bold" }] },
            { type: "text", text: " and " },
            { type: "text", text: "link", marks: [{ type: "link", attrs: { href: "https://example.com" } }] },
          ],
        },
        {
          type: "bulletList",
          content: [
            { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "one" }] }] },
            {
              type: "listItem",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "two" }] },
                {
                  type: "bulletList",
                  content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "nested" }] }] }],
                },
              ],
            },
          ],
        },
        {
          type: "taskList",
          content: [
            { type: "taskItem", attrs: { checked: true }, content: [{ type: "paragraph", content: [{ type: "text", text: "done" }] }] },
            { type: "taskItem", attrs: { checked: false }, content: [{ type: "paragraph", content: [{ type: "text", text: "todo" }] }] },
          ],
        },
        { type: "codeBlock", attrs: { language: "ts" }, content: [{ type: "text", text: "const a = 1;" }] },
        { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "quoted" }] }] },
      ],
    });
    expect(md).toContain("## Title");
    expect(md).toContain("Hello **bold** and [link](https://example.com)");
    expect(md).toContain("- one\n- two\n  - nested");
    expect(md).toContain("- [x] done\n- [ ] todo");
    expect(md).toContain("```ts\nconst a = 1;\n```");
    expect(md).toContain("> quoted");
  });

  it("drops unsafe link schemes", () => {
    const md = docToMarkdown({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }],
        },
      ],
    });
    expect(md).not.toContain("javascript:");
  });
});

describe("docToHtml", () => {
  it("escapes text and wraps a document", () => {
    const html = docToHtml("A <b> title", {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "<script>alert(1)</script>" }] }],
    });
    expect(html).toContain("<title>A &lt;b&gt; title</title>");
    expect(html).toContain("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>");
    expect(html).not.toContain("<script>");
  });

  it("renders lists and tasks", () => {
    const html = docToHtml("t", markdownToDoc("- a\n- b\n\n- [x] done", id));
    expect(html).toContain("<ul><li><p>a</p></li><li><p>b</p></li></ul>");
    expect(html).toContain("checked");
  });
});

describe("markdownToDoc", () => {
  it("parses headings, paragraphs, lists and assigns unique object_ids", () => {
    const doc = markdownToDoc("# Title\n\nSome *text* here\nsecond line\n\n- a\n- b\n  - c\n\n1. x\n2. y", id);
    const types = doc.content!.map((b) => b.type);
    expect(types).toEqual(["heading", "paragraph", "bulletList", "orderedList"]);
    expect(doc.content![0]!.attrs).toMatchObject({ level: 1 });
    const para = doc.content![1]!;
    expect(para.content!.map((t) => t.text).join("")).toBe("Some text here second line");
    expect(para.content![1]!.marks).toEqual([{ type: "italic" }]);

    const ids: string[] = [];
    const walk = (x: { attrs?: Record<string, unknown> | null; content?: unknown[] }) => {
      if (typeof x.attrs?.object_id === "string") ids.push(x.attrs.object_id);
      for (const c of (x.content ?? []) as (typeof x)[]) walk(c);
    };
    walk(doc as never);
    expect(ids.length).toBeGreaterThan(6);
    expect(new Set(ids).size).toBe(ids.length);

    const bullet = doc.content![2]!;
    const second = bullet.content![1]!;
    expect(second.content!.map((c) => c.type)).toEqual(["paragraph", "bulletList"]);
  });

  it("handles code fences, quotes, rules and task lists", () => {
    const doc = markdownToDoc("```js\nlet a;\n```\n\n> quote\n\n---\n\n- [x] done\n- [ ] todo", id);
    expect(doc.content!.map((b) => b.type)).toEqual(["codeBlock", "blockquote", "horizontalRule", "taskList"]);
    expect(doc.content![3]!.content!.map((i) => i.attrs!.checked)).toEqual([true, false]);
  });

  it("returns a single empty paragraph for empty input", () => {
    const doc = markdownToDoc("   \n", id);
    expect(doc.content).toHaveLength(1);
    expect(doc.content![0]!.type).toBe("paragraph");
  });

  it("round-trips through markdown export", () => {
    const src = "# Plan\n\nHello **world**\n\n- one\n- two\n\n1. first\n2. second\n";
    const md = docToMarkdown(markdownToDoc(src, id));
    expect(md).toBe(src);
  });

  it("extracts a title from the first heading", () => {
    expect(markdownTitle("intro\n\n## My **Doc**\n")).toBe("My Doc");
    expect(markdownTitle("no heading")).toBeNull();
  });
});

describe("safeFilename", () => {
  it("strips path separators and falls back", () => {
    expect(safeFilename('a/b\\c:d*e?"f')).toBe("a b c d e f");
    expect(safeFilename("   ", "doc")).toBe("doc");
  });
});