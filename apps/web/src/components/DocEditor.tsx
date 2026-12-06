"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { EditorContent, useEditor, type Editor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useT, type Key } from "@/lib/i18n";
import { docApi, type Doc, type DocComment } from "@/lib/docs";
import { createAutosave, type SaveState } from "@/lib/autosave";
import { checkImage, defaultAlt, imageFilesOf } from "@/lib/image-upload";
import { safeHref } from "@/lib/links";
import { workspaceApi } from "@/lib/api";
import { refApi } from "@/lib/refs-api";
import { extractOutline, extractRequirementBlocks } from "@/lib/doc-outline";
import { BlockIds, jumpToBlock } from "./tiptap/blockIds";
import { Reference } from "./tiptap/reference";
import { LinkPicker } from "./LinkPicker";
import { SaveIndicator } from "./SaveIndicator";

function relativeTime(iso: string, t: (k: Key, v?: Record<string, string | number>) => string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60_000);
  if (m < 1) return t("toolCommentJustNow");
  if (m < 60) return t("toolCommentMinutes", { n: m });
  const h = Math.floor(m / 60);
  if (h < 48) return t("toolCommentHours", { n: h });
  return t("toolCommentDays", { n: Math.floor(h / 24) });
}

function authorName(email: string) {
  const local = email.split("@")[0] || email;
  return local.charAt(0).toUpperCase() + local.slice(1);
}

type Btn = { key: Key; icon: string; run: (e: Editor) => void; active?: (e: Editor) => boolean; className?: string };

function FormatBar({
  editor,
  onLink,
  onRef,
  onComment,
}: {
  editor: Editor;
  onLink: () => void;
  onRef: () => void;
  onComment: () => void;
}) {
  const { t } = useT();
  const btns: Btn[] = [
    { key: "tbBold", icon: "B", run: (e) => e.chain().focus().toggleBold().run(), active: (e) => e.isActive("bold") },
    { key: "tbItalic", icon: "I", run: (e) => e.chain().focus().toggleItalic().run(), active: (e) => e.isActive("italic"), className: "it" },
    { key: "tbH1", icon: "H1", run: (e) => e.chain().focus().toggleHeading({ level: 1 }).run(), active: (e) => e.isActive("heading", { level: 1 }) },
    { key: "tbH2", icon: "H2", run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(), active: (e) => e.isActive("heading", { level: 2 }) },
    { key: "tbBullet", icon: "•", run: (e) => e.chain().focus().toggleBulletList().run(), active: (e) => e.isActive("bulletList") },
    { key: "tbOrdered", icon: "1.", run: (e) => e.chain().focus().toggleOrderedList().run(), active: (e) => e.isActive("orderedList") },
  ];
  return (
    <div role="toolbar" aria-label={t("tbAria")} className="tool-fmt" onMouseDown={(e) => e.preventDefault()}>
      {btns.map((b) => {
        const on = b.active?.(editor) ?? false;
        // Label-in-name: visible glyph must appear in the accessible name (WCAG 2.5.3).
        const name = `${b.icon} ${t(b.key)}`;
        return (
          <button key={b.key} type="button" title={t(b.key)} aria-label={name} aria-pressed={on} className={`${b.className ?? ""}${on ? " on" : ""}`} onClick={() => b.run(editor)}>
            {b.icon}
          </button>
        );
      })}
      <button type="button" title={t("tbLink")} aria-label={t("tbLink")} className={editor.isActive("link") ? " on" : ""} onClick={onLink}>
        {t("tbLink")}
      </button>
      <button
        type="button"
        title={t("tbRef")}
        aria-label={`${t("toolReqBtn")} ${t("tbRef")}`}
        onClick={onRef}
      >
        {t("toolReqBtn")}
      </button>
      <button type="button" title={t("toolComments")} aria-label={t("toolComments")} onClick={onComment}>
        {t("toolComments")}
      </button>
    </div>
  );
}

function initials(email: string) {
  return (email.split("@")[0] || "?").slice(0, 2).toUpperCase();
}

export function DocEditor({ workspaceId, docId }: { workspaceId: string; docId: string }) {
  const { t } = useT();
  const [doc, setDoc] = useState<Doc | null | undefined>(undefined);
  useEffect(() => {
    docApi.get(docId).then(setDoc);
  }, [docId]);
  if (doc === undefined) return <p className="p-6 text-muted">{t("loadingDoc")}</p>;
  if (doc === null)
    return (
      <div className="p-6">
        <Link href={`/workspaces/${workspaceId}/docs`} className="text-primary-text underline">
          {t("back")}
        </Link>
      </div>
    );
  return <Loaded workspaceId={workspaceId} doc={doc} />;
}

function Loaded({ workspaceId, doc }: { workspaceId: string; doc: Doc }) {
  const { t, lang, setLang } = useT();
  const [state, setState] = useState<SaveState>("saved");
  const [msg, setMsg] = useState("");
  const [conflict, setConflict] = useState(false);
  const [title, setTitle] = useState(doc.title);
  const [wsName, setWsName] = useState("");
  const [meEmail, setMeEmail] = useState("");
  const [picker, setPicker] = useState(false);
  const [slash, setSlash] = useState<{ top: number; left: number } | null>(null);
  const [json, setJson] = useState<JSONContent>(doc.content);
  const [resolved, setResolved] = useState<Record<string, { status: string; label?: string; href?: string }>>({});
  const [activeOutline, setActiveOutline] = useState<string | null>(null);
  const [comments, setComments] = useState<DocComment[]>([]);
  const [draft, setDraft] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const revision = useRef(doc.revision);
  const titleRef = useRef(doc.title);
  const contentRef = useRef(doc.content);
  const titleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveChain = useRef(Promise.resolve());
  const fileInput = useRef<HTMLInputElement>(null);
  const save = useRef<ReturnType<typeof createAutosave<JSONContent>> | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const paperRef = useRef<HTMLElement>(null);
  const commentsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    workspaceApi.get(workspaceId).then((w) => w && setWsName(w.name));
    workspaceApi.me().then((m) => m && setMeEmail(m.email));
  }, [workspaceId]);

  useEffect(() => {
    docApi.listComments(doc.id).then(setComments).catch(() => setComments([]));
  }, [doc.id]);

  const persist = useCallback((fields: { content?: JSONContent; title?: string }) => {
    const run = async () => {
      const r = await docApi.save(doc.id, {
        base_revision: revision.current,
        content: fields.content,
        title: fields.title,
      });
      if ("conflict" in r) {
        setConflict(true);
        throw new Error("conflict");
      }
      revision.current = r.revision;
    };
    const next = saveChain.current.then(run, run);
    saveChain.current = next.catch(() => {});
    return next;
  }, [doc.id]);

  useEffect(() => {
    const a = createAutosave<JSONContent>({
      onState: setState,
      save: async (c) => {
        contentRef.current = c;
        await persist({ content: c, title: titleRef.current });
      },
    });
    save.current = a;
    const hide = () => {
      if (document.visibilityState === "hidden") void a.flush();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      if (titleTimer.current) clearTimeout(titleTimer.current);
      void a.flush().finally(() => a.dispose());
    };
  }, [doc.id, persist]);

  function onTitleChange(next: string) {
    setTitle(next);
    titleRef.current = next;
    setState("dirty");
    if (titleTimer.current) clearTimeout(titleTimer.current);
    titleTimer.current = setTimeout(() => {
      void (async () => {
        try {
          setState("saving");
          await persist({ title: next.trim() || titleRef.current, content: contentRef.current });
          setState("saved");
        } catch {
          setState("error");
        }
      })();
    }, 600);
  }

  async function postComment() {
    const body = draft.trim();
    if (!body || commentBusy) return;
    setCommentBusy(true);
    try {
      const c = await docApi.createComment(doc.id, body);
      setComments((prev) => [...prev, c]);
      setDraft("");
    } catch {
      setMsg(t("errorBody"));
    } finally {
      setCommentBusy(false);
    }
  }

  async function resolveOne(id: string) {
    try {
      const c = await docApi.resolveComment(doc.id, id);
      setComments((prev) => prev.map((x) => (x.id === id ? c : x)));
    } catch {
      setMsg(t("errorBody"));
    }
  }

  const insertImages = useCallback(
    async (editor: Editor, files: File[]) => {
      for (const f of files) {
        const problem = checkImage(f);
        if (problem) {
          setMsg(t(problem));
          continue;
        }
        setMsg(t("uploading"));
        const r = await docApi.uploadImage(workspaceId, f);
        if ("problem" in r) {
          setMsg(t(r.problem));
          continue;
        }
        editor.chain().focus().setImage({ src: r.url, alt: defaultAlt(f.name) }).run();
        setMsg("");
      }
    },
    [t, workspaceId],
  );

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, protocols: ["http", "https"], autolink: true } }),
      Image,
      TaskList,
      TaskItem.configure({ nested: true }),
      BlockIds,
      Reference.configure({ workspaceId }),
    ],
    content: doc.content,
    editorProps: {
      attributes: { "aria-label": t("editorLabel"), role: "textbox", "aria-multiline": "true", class: "prose-doc outline-none" },
      handlePaste: (_v, ev) => {
        const files = imageFilesOf(ev.clipboardData?.files);
        if (!files.length || !editorRef.current) return false;
        ev.preventDefault();
        void insertImages(editorRef.current, files);
        return true;
      },
      handleDrop: (_v, ev) => {
        const files = imageFilesOf((ev as DragEvent).dataTransfer?.files);
        if (!files.length || !editorRef.current) return false;
        ev.preventDefault();
        void insertImages(editorRef.current, files);
        return true;
      },
      handleKeyDown: (_v, ev) => {
        if (ev.key === "/" && !ev.ctrlKey && !ev.metaKey) {
          // defer so the slash character is already in the doc
          requestAnimationFrame(() => {
            const sel = window.getSelection();
            const rect = sel?.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
            const paper = paperRef.current?.getBoundingClientRect();
            if (rect && paper) setSlash({ top: rect.bottom - paper.top + 8, left: Math.min(rect.left - paper.left, paper.width - 280) });
            else setSlash({ top: 80, left: 40 });
          });
        }
        if (ev.key === "Escape") setSlash(null);
        return false;
      },
    },
    onUpdate: ({ editor: e }) => {
      const j = e.getJSON();
      setJson(j);
      save.current?.change(j);
      const text = e.state.doc.textBetween(Math.max(0, e.state.selection.from - 1), e.state.selection.from, "");
      if (text !== "/") setSlash(null);
    },
  });

  useJumpToFocus(editor, (m) => setMsg(m ? t(m) : ""));
  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  const outline = useMemo(() => extractOutline(json), [json]);
  const reqs = useMemo(() => extractRequirementBlocks(json), [json]);

  const reqIdsKey = reqs.map((r) => r.refId).filter(Boolean).join(",");
  useEffect(() => {
    const ids = reqIdsKey ? reqIdsKey.split(",") : [];
    if (!ids.length) {
      setResolved({});
      return;
    }
    let cancelled = false;
    refApi.resolve(workspaceId, ids).then((map) => {
      if (cancelled) return;
      const next: Record<string, { status: string; label?: string; href?: string }> = {};
      for (const id of ids) {
        const r = map[id];
        if (!r) next[id] = { status: "broken" };
        else if (r.status === "ok") next[id] = { status: "ok", label: r.target.label, href: r.target.href };
        else next[id] = { status: "broken" };
      }
      setResolved(next);
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, reqIdsKey]);

  if (!editor) return <p className="p-6 text-muted">{t("loadingDoc")}</p>;

  function setLink() {
    const prev = editor!.getAttributes("link").href as string | undefined;
    const raw = window.prompt(t("linkPrompt"), prev ?? "https://");
    if (raw === null) return;
    if (raw.trim() === "") {
      editor!.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    const href = safeHref(raw);
    if (!href) {
      setMsg(t("linkBad"));
      return;
    }
    setMsg("");
    editor!.chain().focus().extendMarkRange("link").setLink({ href }).run();
  }

  function insertCallout() {
    editor!.chain()
      .focus()
      .insertContent({
        type: "blockquote",
        content: [{ type: "paragraph", content: [{ type: "text", text: t("toolCalloutPlaceholder") }] }],
      })
      .run();
    setSlash(null);
  }

  function jumpOutline(id: string) {
    if (!editor) return;
    setActiveOutline(id);
    jumpToBlock(editor, id, !matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  const onBoardCount = reqs.filter((r) => r.refType === "board" && resolved[r.refId ?? ""]?.status === "ok").length;

  return (
    <div className="tool">
      <header className="tool-topbar">
        <Link href={`/workspaces/${workspaceId}/docs`} className="tool-icon-btn" aria-label={t("back")}>
          ‹
        </Link>
        <Link href={`/workspaces/${workspaceId}`} className="tool-crumb tool-wide-only">
          {wsName || t("workspaces")}
        </Link>
        <span className="tool-crumb tool-wide-only">/</span>
        <input
          className="tool-name"
          value={title}
          aria-label={t("docTitle")}
          onChange={(e) => onTitleChange(e.target.value)}
          onBlur={() => {
            if (titleTimer.current) {
              clearTimeout(titleTimer.current);
              titleTimer.current = null;
            }
            const trimmed = title.trim();
            if (!trimmed) return;
            void (async () => {
              try {
                setState("saving");
                await persist({ title: trimmed, content: contentRef.current });
                setState("saved");
              } catch {
                setState("error");
              }
            })();
          }}
        />
        <SaveIndicator state={state} compact onRetry={() => save.current?.retry()} onSaveNow={() => save.current?.flush()} />
        <span className="tool-spacer" />
        <div className="tool-avatars" aria-label={t("toolCollaborators")}>
          <span title={meEmail || t("toolYou")}>{initials(meEmail || "you")}</span>
          <span title="Mali">MA</span>
        </div>
        <Link href={`/workspaces/${workspaceId}/auth`} className="tool-btn">
          <span className="tool-btn-share-label">{t("share")}</span>
          <span className="tool-narrow-only">{t("share")}</span>
        </Link>
        <button type="button" className="tool-btn" aria-label={t("lang")} onClick={() => setLang(lang === "en" ? "th" : "en")}>
          {t("lang")}
        </button>
        <Link href={`/workspaces/${workspaceId}/packages/new?doc=${doc.id}`} className="tool-btn tool-btn-primary">
          <span className="tool-wide-only">{t("reviewPackageShort")}</span>
          <span className="tool-narrow-only">{t("packageNav")}</span>
        </Link>
      </header>

      {conflict && (
        <div role="alert" className="tool-conflict">
          {t("conflictMsg")}{" "}
          <button type="button" className="tool-btn" onClick={() => location.reload()}>
            {t("reload")}
          </button>
        </div>
      )}

      <div className="tool-stage">
        <aside className="tool-panel" style={{ padding: 12 }}>
          <h2>{t("toolOutline")}</h2>
          <nav className="tool-outline">
            {outline.length === 0 ? (
              <p className="text-muted px-2">{t("toolNoOutline")}</p>
            ) : (
              outline.map((h) => (
                <button key={h.id} type="button" className={activeOutline === h.id ? "on" : ""} style={{ paddingLeft: 8 + (h.level - 1) * 12 }} onClick={() => jumpOutline(h.id)}>
                  {h.text}
                </button>
              ))
            )}
          </nav>
          <h2 style={{ marginTop: 20 }}>{t("toolReqs")}</h2>
          <nav className="tool-outline">
            {reqs.length === 0 ? (
              <p className="text-muted px-2">{t("toolNoDocReqs")}</p>
            ) : (
              reqs.map((r) => {
                const st = r.refId ? resolved[r.refId]?.status : undefined;
                const broken = st === "broken";
                const onBoard = r.refType === "board" && st === "ok";
                const humanLabel = (r.refId && resolved[r.refId]?.label) || r.label;
                return (
                  <button
                    key={r.id + (r.refId ?? "")}
                    type="button"
                    style={broken ? { color: "var(--sn-danger)" } : undefined}
                    onClick={() => {
                      jumpOutline(r.id);
                      const href = r.refId ? resolved[r.refId]?.href : undefined;
                      if (href && onBoard) location.href = href;
                    }}
                  >
                    {humanLabel}
                    {onBoard ? <span className="tool-badge"> {t("toolOnBoard")}</span> : null}
                    {broken ? ` · ${t("refBroken")}` : null}
                  </button>
                );
              })
            )}
          </nav>
        </aside>

        <main className="tool-doc-main">
          <FormatBar
            editor={editor}
            onLink={setLink}
            onRef={() => setPicker(true)}
            onComment={() => commentsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })}
          />
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            hidden
            aria-hidden
            tabIndex={-1}
            onChange={(e) => {
              const fs = imageFilesOf(e.target.files);
              e.target.value = "";
              if (fs.length) void insertImages(editor, fs);
            }}
          />
          <article className="tool-paper" ref={paperRef as never}>
            <h1 style={{ margin: "0 0 8px", fontSize: 32, letterSpacing: "-0.03em" }}>{title}</h1>
            <div style={{ color: "var(--sn-text-muted)", fontSize: 13, marginBottom: 28 }}>
              {t("toolDocMeta", { n: onBoardCount })}
            </div>
            <div style={{ position: "relative" }}>
              <EditorContent editor={editor} />
              {slash && (
                <div className="tool-slash-menu" style={{ top: slash.top, left: slash.left }} role="listbox" aria-label={t("toolSlashMenu")}>
                  <button
                    type="button"
                    role="option"
                    onClick={() => {
                      setSlash(null);
                      setPicker(true);
                    }}
                  >
                    {t("toolInsertReq")}
                  </button>
                  <button
                    type="button"
                    role="option"
                    onClick={() => {
                      setSlash(null);
                      setPicker(true);
                    }}
                  >
                    {t("toolInsertBoardLink")}
                  </button>
                  <button type="button" role="option" onClick={insertCallout}>
                    {t("toolInsertCallout")}
                  </button>
                </div>
              )}
            </div>
          </article>
          <p role="status" className="px-4 pb-4 min-h-5 text-sm text-muted">
            {msg}
          </p>
        </main>

        <aside className="tool-right" ref={commentsRef as never} aria-label={t("toolComments")}>
          <h2 style={{ margin: "0 0 8px", fontSize: 12, textTransform: "uppercase", color: "var(--sn-text-muted)" }}>{t("toolComments")}</h2>
          {comments.length === 0 ? (
            <div className="tool-comment">{t("toolCommentsEmpty")}</div>
          ) : (
            comments.map((c) => (
              <div key={c.id} className={`tool-comment${c.resolved_at ? " resolved" : ""}`}>
                <div className="tool-comment-meta">
                  <strong>{authorName(c.author_email)}</strong> · {relativeTime(c.created_at, t)}
                  {c.resolved_at ? ` · ${t("toolCommentResolved")}` : ""}
                </div>
                {c.body}
                {!c.resolved_at ? (
                  <div className="tool-comment-actions">
                    <button type="button" className="tool-btn" onClick={() => void resolveOne(c.id)}>
                      {t("toolCommentResolve")}
                    </button>
                  </div>
                ) : null}
              </div>
            ))
          )}
          <div className="tool-comment-compose">
            <label className="sr-only" htmlFor="doc-comment-draft">
              {t("toolCommentPlaceholder")}
            </label>
            <textarea
              id="doc-comment-draft"
              value={draft}
              placeholder={t("toolCommentPlaceholder")}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button type="button" className="tool-btn tool-btn-primary" disabled={commentBusy || !draft.trim()} onClick={() => void postComment()}>
              {t("toolCommentPost")}
            </button>
          </div>
        </aside>
      </div>

      <LinkPicker
        open={picker}
        workspaceId={workspaceId}
        onClose={() => setPicker(false)}
        onPick={(tg) => {
          setPicker(false);
          // remove trailing slash if present
          const { from } = editor.state.selection;
          if (from > 0) {
            const ch = editor.state.doc.textBetween(from - 1, from, "");
            if (ch === "/") editor.chain().focus().deleteRange({ from: from - 1, to: from }).run();
          }
          editor
            .chain()
            .focus()
            .insertContent([{ type: "reference", attrs: { ref_type: tg.ref.type, ref_id: tg.ref.object_id } }, { type: "text", text: " " }])
            .run();
        }}
      />
    </div>
  );
}

function useJumpToFocus(editor: Editor | null, say: (m: "jumpedTo" | "jumpMissing" | null) => void) {
  const focus = useSearchParams().get("focus");
  useEffect(() => {
    if (!editor || !focus) return;
    const tm = setTimeout(() => {
      const found = jumpToBlock(editor, focus, !matchMedia("(prefers-reduced-motion: reduce)").matches);
      say(found ? "jumpedTo" : "jumpMissing");
    }, 150);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, focus]);
}
