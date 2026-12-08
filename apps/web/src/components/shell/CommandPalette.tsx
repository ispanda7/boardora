"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useT, type Key } from "@/lib/i18n";
import { searchWorkspace, type SearchResult } from "@/lib/shell-data";
import { CAPS } from "@/lib/permissions";
import { useFocusTrap } from "./hooks";
import {
  IconBoardSmall,
  IconClose,
  IconDocLines,
  IconInvite,
  IconMembers,
  IconPackage,
  IconPlus,
  IconSearch,
  IconWorkspaces,
} from "./icons";
import { workspaceBase } from "./nav";
import { useShell } from "./ShellContext";

type Entry = {
  key: string;
  label: string;
  hint: string;
  href: string;
  icon: ReactNode;
  /** Body snippet for results that matched by content. */
  snippet?: string;
  section: "suggested" | "results" | "boards" | "docs" | "members" | "actions";
};

/** Body snippet: the explicit highlight, else whatever follows "Board · " / "Doc · " in the subtitle. */
function snippetOf(r: SearchResult): string | undefined {
  if (r.highlight) return r.highlight;
  if ((r.type === "board" || r.type === "doc") && r.subtitle?.includes(" · ")) return r.subtitle.split(" · ").slice(1).join(" · ") || undefined;
  return undefined;
}

function sectionOf(r: SearchResult): Entry["section"] {
  return r.type === "board" ? "boards" : r.type === "doc" ? "docs" : r.type === "member" ? "members" : r.type === "action" ? "actions" : "results";
}

/** Wraps the typed term in <mark> (case-insensitive) so the match is visible without relying on colour alone. */
function Snippet({ text, term }: { text: string; term: string }) {
  if (!term) return <>{text}</>;
  const lower = text.toLowerCase();
  const needle = term.toLowerCase();
  const out: ReactNode[] = [];
  let i = 0;
  let key = 0;
  for (;;) {
    const j = lower.indexOf(needle, i);
    if (j < 0) {
      out.push(text.slice(i));
      break;
    }
    if (j > i) out.push(text.slice(i, j));
    out.push(<mark key={key++}>{text.slice(j, j + needle.length)}</mark>);
    i = j + needle.length;
  }
  return <>{out}</>;
}

const LIST_ID = "ws-palette-list";
const optionId = (i: number) => `ws-palette-opt-${i}`;

function iconFor(type: string, id: string): ReactNode {
  if (type === "board") return <IconBoardSmall size={16} />;
  if (type === "doc") return <IconDocLines size={16} />;
  if (type === "member") return <IconMembers size={16} />;
  if (type === "workspace") return <IconWorkspaces size={16} />;
  if (id === "review") return <IconPackage size={16} />;
  if (id === "invite") return <IconInvite size={16} />;
  return <IconPlus size={16} />;
}

export function CommandPalette() {
  const { t } = useT();
  const sh = useShell();
  const router = useRouter();
  const { workspaceId, openPalette: open } = sh;
  const setOpenPalette = sh.setOpenPalette;

  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [remote, setRemote] = useState<SearchResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);

  const close = () => setOpenPalette(false);
  useFocusTrap(dialogRef, open, { onEscape: close, initialFocus: () => inputRef.current });

  // Fresh state every time the palette opens.
  useEffect(() => {
    if (!open) return;
    setQ("");
    setRemote(null);
    setLoading(false);
    setFailed(false);
    setActive(0);
  }, [open]);

  // Server search (debounced). Requests are aborted when the query changes or the palette closes.
  useEffect(() => {
    if (!open || !workspaceId) return;
    const term = q.trim();
    if (!term) {
      setRemote(null);
      setLoading(false);
      setFailed(false);
      return;
    }
    setLoading(true);
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      searchWorkspace(workspaceId, term, ctrl.signal)
        .then((r) => {
          if (ctrl.signal.aborted) return;
          setRemote(r);
          setFailed(false);
          setLoading(false);
        })
        .catch(() => {
          if (ctrl.signal.aborted) return;
          setRemote([]);
          setFailed(true);
          setLoading(false);
        });
    }, 180);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, open, workspaceId]);

  const term = q.trim().toLowerCase();

  const entries = useMemo<Entry[]>(() => {
    const out: Entry[] = [];
    if (workspaceId) {
      const base = workspaceBase(workspaceId);
      const actionLabel = (id: string, fallback: string): string => {
        const k: Partial<Record<string, Key>> = {
          "new-board": "wsNewBoard",
          "new-doc": "wsNewDoc",
          review: "wsReview",
          invite: "invite",
        };
        const key = k[id];
        return key ? t(key) : fallback;
      };
      const typeLabel = (r: SearchResult): string => {
        if (r.type === "board") return t("wsTypeBoard");
        if (r.type === "doc") return t("wsTypeDoc");
        if (r.type === "action") return t("wsTypeAction");
        if (r.type === "member") {
          const role = r.subtitle ?? "";
          return role in CAPS ? `${t("wsTypeMember")} · ${t(`role_${role}` as Key)}` : t("wsTypeMember");
        }
        return r.subtitle ?? "";
      };
      if (!term) {
        const actions: Array<[string, string, string]> = [
          ["new-board", t("wsNewBoard"), `${base}/boards?new=1`],
          ["new-doc", t("wsNewDoc"), `${base}/docs?new=1`],
          ["review", t("wsReview"), `${base}/packages/new`],
          ["invite", t("invite"), `${base}/settings/members`],
        ];
        for (const [id, label, href] of actions) {
          out.push({ key: `action:${id}`, label, hint: t("wsTypeAction"), href, icon: iconFor("action", id), section: "suggested" });
        }
        for (const it of sh.recent.slice(0, 6)) {
          out.push({
            key: `${it.type}:${it.id}`,
            label: it.title,
            hint: it.type === "doc" ? t("wsTypeDoc") : t("wsTypeBoard"),
            href: it.href,
            icon: iconFor(it.type, it.id),
            section: "suggested",
          });
        }
      } else {
        for (const r of remote ?? []) {
          out.push({
            key: `${r.type}:${r.id}`,
            label: r.type === "action" ? actionLabel(r.id, r.title) : r.title,
            hint: typeLabel(r),
            href: r.href,
            icon: iconFor(r.type, r.id),
            snippet: snippetOf(r),
            section: sectionOf(r),
          });
        }
      }
    } else {
      // List mode: search the workspace names we already have.
      for (const w of sh.workspaces ?? []) {
        if (term && !w.name.toLowerCase().includes(term)) continue;
        out.push({
          key: `workspace:${w.id}`,
          label: w.name,
          hint: w.role && w.role in CAPS ? t(`role_${w.role}` as Key) : t("wsTypeWorkspace"),
          href: workspaceBase(w.id),
          icon: iconFor("workspace", w.id),
          section: term ? "results" : "suggested",
        });
      }
      const create = t("wsCreateWorkspace");
      if (!term || create.toLowerCase().includes(term)) {
        out.push({
          key: "action:create",
          label: create,
          hint: t("wsTypeAction"),
          href: "/workspaces#create",
          icon: iconFor("action", "create"),
          section: term ? "results" : "suggested",
        });
      }
    }
    return out;
  }, [workspaceId, term, remote, sh.recent, sh.workspaces, t]);

  const activeIdx = entries.length === 0 ? -1 : Math.min(active, entries.length - 1);

  useEffect(() => {
    if (!open || activeIdx < 0) return;
    document.getElementById(optionId(activeIdx))?.scrollIntoView({ block: "nearest" });
  }, [open, activeIdx]);

  if (!open) return null;

  const go = (e: Entry | undefined) => {
    if (!e) return;
    close();
    router.push(e.href);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (entries.length) setActive((activeIdx + 1) % entries.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (entries.length) setActive((activeIdx - 1 + entries.length) % entries.length);
    } else if (e.key === "Enter") {
      if (e.nativeEvent.isComposing) return; // IME (Thai) composition in progress
      e.preventDefault();
      go(entries[activeIdx]);
    }
  };

  const waiting = !!workspaceId && !!term && loading;
  const empty = !!term && !waiting && entries.length === 0;
  let status = "";
  if (waiting) status = t("wsSearching");
  else if (failed) status = t("wsSearchFailed");
  else if (empty) status = t("wsNoResults", { q: q.trim() });
  else if (term && entries.length > 0) status = t("pickerCount", { n: entries.length });

  const sectionLabel = (s: Entry["section"]) =>
    s === "suggested"
      ? t("wsPaletteSuggested")
      : s === "boards"
        ? t("wsPaletteBoards")
        : s === "docs"
          ? t("wsPaletteDocs")
          : s === "members"
            ? t("wsPaletteMembers")
            : s === "actions"
              ? t("wsPaletteActions")
              : t("wsPaletteResults");

  return (
    <div
      className="ws-palette-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t("wsCommandPalette")} className="ws-palette">
        <div className="ws-palette-input">
          <IconSearch size={18} />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={LIST_ID}
            aria-autocomplete="list"
            aria-activedescendant={activeIdx >= 0 ? optionId(activeIdx) : undefined}
            aria-label={t("wsSearch")}
            placeholder={workspaceId ? t("wsSearchHint") : t("wsSearchWorkspacesHint")}
            autoComplete="off"
            spellCheck={false}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <button type="button" className="icon-btn" aria-label={t("close")} onClick={close}>
            <IconClose size={16} />
          </button>
        </div>

        <ul id={LIST_ID} role="listbox" aria-label={t("wsCommandPalette")} className="ws-palette-list">
          {entries.map((e, i) => (
            <li key={e.key} role="presentation">
              {(i === 0 || entries[i - 1]!.section !== e.section) && <div className="ws-palette-section" role="presentation">{sectionLabel(e.section)}</div>}
              <div
                id={optionId(i)}
                role="option"
                aria-selected={i === activeIdx}
                className={i === activeIdx ? "ws-palette-opt on" : "ws-palette-opt"}
                onMouseMove={() => i !== activeIdx && setActive(i)}
                onClick={() => go(e)}
              >
                <span className="ws-palette-ico" aria-hidden="true">
                  {e.icon}
                </span>
                <span className="ws-palette-text">
                  <span className="ws-palette-label">{e.label}</span>
                  {e.snippet ? (
                    <span className="ws-palette-snippet">
                      <Snippet text={e.snippet} term={q.trim()} />
                    </span>
                  ) : null}
                </span>
                <span className="ws-palette-hint">{e.hint}</span>
              </div>
            </li>
          ))}
        </ul>

        <p className="ws-palette-status" role="status" aria-live="polite">
          {status}
        </p>
        <p className="ws-palette-foot">{t("wsPaletteHint")}</p>
      </div>
    </div>
  );
}
