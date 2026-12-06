"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState, type RefObject } from "react";
import { useT } from "@/lib/i18n";
import { fetchHome } from "@/lib/shell-data";
import type { AttentionItem } from "@/lib/home-derive";
import { CAPS, can } from "@/lib/permissions";
import type { MemberRole } from "@/lib/workspace";
import { IconBell, IconBoards, IconChevronDown, IconDocs, IconHelp, IconMenu, IconPlus, IconSearch } from "./icons";
import { currentLabelKey, workspaceBase } from "./nav";
import { Popover, type Placement } from "./Popover";
import { useShell, type ShellCrumb } from "./ShellContext";

/** Unknown/loading role keeps creation visible; the server re-checks every write. */
export function canCreate(role: string | undefined): boolean {
  if (!role) return true;
  return role in CAPS ? can(role as MemberRole, "edit") : false;
}

/** New board / New doc menu, shared by the top bar split button and the mobile FAB. */
export function NewMenu({
  open,
  onClose,
  anchorRef,
  placement = "bottom-end",
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
  placement?: Placement;
}) {
  const { t } = useT();
  const { workspaceId } = useShell();
  const router = useRouter();
  if (!workspaceId) return null;
  const base = workspaceBase(workspaceId);
  const go = (path: string) => {
    onClose();
    router.push(path);
  };
  return (
    <Popover open={open} onClose={onClose} anchorRef={anchorRef} label={t("wsNew")} placement={placement} className="split-menu open">
      <button type="button" role="menuitem" onClick={() => go(`${base}/boards?new=1`)}>
        <IconBoards size={16} />
        {t("wsNewBoard")}
      </button>
      <button type="button" role="menuitem" onClick={() => go(`${base}/docs?new=1`)}>
        <IconDocs size={16} />
        {t("wsNewDoc")}
      </button>
    </Popover>
  );
}

export function TopBar({ crumbs }: { crumbs?: ShellCrumb[] }) {
  const { t } = useT();
  const sh = useShell();
  const pathname = usePathname() || "";
  const router = useRouter();
  const { mode, workspaceId, workspaceName, attentionCount } = sh;

  const [newOpen, setNewOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const caretRef = useRef<HTMLButtonElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const helpRef = useRef<HTMLButtonElement>(null);

  const [modKey, setModKey] = useState("Ctrl K");
  useEffect(() => {
    if (/Mac|iPhone|iPad/i.test(navigator.platform)) setModKey("⌘K");
  }, []);

  // Attention items load when the popover opens.
  const [items, setItems] = useState<AttentionItem[] | null>(null);
  useEffect(() => {
    if (!bellOpen || !workspaceId) return;
    const ctrl = new AbortController();
    fetchHome(workspaceId, ctrl.signal)
      .then((h) => setItems(h.attention))
      .catch(() => {
        if (!ctrl.signal.aborted) setItems([]);
      });
    return () => ctrl.abort();
  }, [bellOpen, workspaceId]);

  const base = workspaceId ? workspaceBase(workspaceId) : null;
  const here: ShellCrumb[] = crumbs && crumbs.length > 0 ? crumbs : [{ label: t(currentLabelKey(workspaceId, pathname)) }];
  const trail: Array<ShellCrumb & { wide?: boolean }> =
    mode === "workspace" && base
      ? [
          { label: t("workspaces"), href: "/workspaces", wide: true },
          ...(workspaceName ? [{ label: workspaceName, href: base, wide: false }] : []),
          ...here,
        ]
      : here;

  const showNew = mode === "workspace" && canCreate(sh.role);
  const bellLabel = attentionCount > 0 ? `${t("wsNotifications")}: ${t("wsAttentionCount", { n: attentionCount })}` : t("wsNotifications");

  return (
    <header className="ws-topbar" role="banner">
      <button
        type="button"
        className="icon-btn menu-btn"
        aria-label={t("wsOpenNav")}
        aria-controls="ws-sidebar"
        aria-expanded={sh.drawerOpen}
        onClick={() => sh.setDrawerOpen(true)}
      >
        <IconMenu size={20} />
      </button>

      <nav className="ws-crumb" aria-label={t("wsBreadcrumb")}>
        {trail.map((c, i) => {
          const last = i === trail.length - 1;
          return (
            <Fragment key={`${i}-${c.label}`}>
              {last ? (
                <span className="here" aria-current="page">
                  {c.label}
                </span>
              ) : c.href ? (
                <Link href={c.href} className={c.wide ? "wide" : undefined}>
                  {c.label}
                </Link>
              ) : (
                <span className={c.wide ? "wide" : undefined}>{c.label}</span>
              )}
              {!last && (
                <span className={c.wide ? "sep wide" : "sep"} aria-hidden="true">
                  /
                </span>
              )}
            </Fragment>
          );
        })}
      </nav>

      <button
        type="button"
        className="ws-search"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        onClick={() => sh.setOpenPalette(true)}
      >
        <IconSearch size={16} />
        <span>{mode === "workspace" ? t("wsSearchHint") : t("wsSearchWorkspacesHint")}</span>
        <kbd aria-hidden="true">{modKey}</kbd>
      </button>

      <span className="spacer mobile-only" aria-hidden="true" />
      <button type="button" className="icon-btn mobile-only" aria-label={t("wsSearch")} aria-haspopup="dialog" onClick={() => sh.setOpenPalette(true)}>
        <IconSearch size={18} />
      </button>

      <div className="ws-top-actions">
        {showNew && (
          <div className="split-btn">
            <button
              type="button"
              className="main"
              aria-label={t("wsNewBoard")}
              onClick={() => base && router.push(`${base}/boards?new=1`)}
            >
              <IconPlus size={16} />
              <span className="label">{t("wsNew")}</span>
            </button>
            <button
              ref={caretRef}
              type="button"
              className="caret"
              aria-label={t("wsMoreCreate")}
              aria-haspopup="menu"
              aria-expanded={newOpen}
              onClick={() => setNewOpen((v) => !v)}
            >
              <IconChevronDown size={16} />
            </button>
            <NewMenu open={newOpen} onClose={() => setNewOpen(false)} anchorRef={caretRef} />
          </div>
        )}

        <button
          ref={bellRef}
          type="button"
          className="icon-btn"
          aria-label={bellLabel}
          aria-haspopup="dialog"
          aria-expanded={bellOpen}
          onClick={() => setBellOpen((v) => !v)}
        >
          <IconBell size={18} />
          {attentionCount > 0 && <span className="dot" aria-hidden="true" />}
        </button>
        <Popover open={bellOpen} onClose={() => setBellOpen(false)} anchorRef={bellRef} role="dialog" label={t("wsNotifications")} placement="bottom-end" className="dropdown">
          <div style={{ padding: "8px 10px 4px", fontSize: 13 }}>
            <strong>{t("wsNotifications")}</strong>
            <p className="muted tiny" style={{ margin: "2px 0 0" }} role="status">
              {attentionCount > 0 ? t("wsAttentionCount", { n: attentionCount }) : t("wsCaughtUp")}
            </p>
          </div>
          {(items ?? []).slice(0, 5).map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                setBellOpen(false);
                router.push(a.href);
              }}
            >
              <strong style={{ fontSize: 13 }}>{a.title}</strong>
              <span style={{ fontSize: 12 }}>{a.body}</span>
            </button>
          ))}
          {base && attentionCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setBellOpen(false);
                router.push(base);
              }}
            >
              <strong style={{ fontSize: 13, color: "var(--sn-primary-text)" }}>{t("wsViewAll")}</strong>
            </button>
          )}
        </Popover>

        <button
          ref={helpRef}
          type="button"
          className="icon-btn"
          aria-label={t("wsHelp")}
          aria-haspopup="dialog"
          aria-expanded={helpOpen}
          onClick={() => setHelpOpen((v) => !v)}
        >
          <IconHelp size={18} />
        </button>
        <Popover open={helpOpen} onClose={() => setHelpOpen(false)} anchorRef={helpRef} role="dialog" label={t("wsHelp")} placement="bottom-end" className="dropdown">
          <p style={{ margin: 0, padding: "8px 10px", fontSize: 13 }}>{t("wsHelpLink")}</p>
        </Popover>
      </div>
    </header>
  );
}
