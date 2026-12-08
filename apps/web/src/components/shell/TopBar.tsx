"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useT, type Key } from "@/lib/i18n";
import { workspaceApi, type NotificationItem } from "@/lib/api";
import { CAPS, can } from "@/lib/permissions";
import type { MemberRole } from "@/lib/workspace";
import { IconBell, IconBoards, IconChevronDown, IconDocs, IconHelp, IconMenu, IconPlus, IconSearch } from "./icons";
import { currentLabelKey, workspaceBase } from "./nav";
import { Popover, type Placement } from "./Popover";
import { useShell, type ShellCrumb } from "./ShellContext";

type TFn = (k: Key, vars?: Record<string, string | number>) => string;

/** Localised one-line title from kind + payload (see lib/server/notifications.ts for the payload shapes). */
function notifTitle(t: TFn, n: NotificationItem): string {
  const p = n.payload || {};
  const str = (k: string) => String(p[k] ?? "");
  const role = (r: string) => (r in CAPS ? t(`role_${r}` as Key) : r);
  const status = (s: string) =>
    s === "succeeded" ? t("wsPkgResultSucceeded") : s === "failed" ? t("wsPkgResultFailed") : s === "pending" ? t("wsPkgResultPending") : s;
  switch (n.kind) {
    case "invited":
      return t("notifInvited", { workspace: str("workspace_name") });
    case "joined":
      return t("notifJoined", { email: str("email"), role: role(str("role")) });
    case "comment":
      return t("notifComment", { actor: str("actor"), target: str("doc_title") });
    case "mention":
      return t("notifMention", { actor: str("actor"), target: str("doc_title") });
    case "package_ready":
      return t("notifPackageReady", { label: str("label") });
    case "package_sent":
      return t("notifPackageSent", { actor: str("actor"), label: str("label") });
    case "package_result":
      return t("notifPackageResult", { label: str("label"), status: status(str("status")) });
    default:
      return str("workspace_name") || n.kind;
  }
}

/** Where a notification leads: payload.href, a pending invite's join link, else the workspace. */
function notifHref(n: NotificationItem, fallback: string): string {
  const p = n.payload || {};
  if (typeof p.href === "string" && p.href.startsWith("/")) return p.href;
  if (n.kind === "invited" && typeof p.token === "string" && p.token) return `/join/${encodeURIComponent(p.token)}`;
  return n.workspace_id ? workspaceBase(n.workspace_id) : fallback;
}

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

  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [notifState, setNotifState] = useState<"loading" | "ok" | "error">("loading");

  const refreshNotifs = useCallback(() => {
    workspaceApi.notifications
      .list()
      .then((r) => {
        setNotifs(r.items);
        setUnread(r.unread);
        setNotifState("ok");
      })
      .catch(() => setNotifState("error"));
  }, []);

  // Prefer SSE; fall back to 30s polling when the stream is unavailable.
  useEffect(() => {
    if (mode !== "workspace") return;
    refreshNotifs();
    let es: EventSource | null = null;
    let pollId: number | null = null;
    let usePoll = false;
    const startPoll = () => {
      if (pollId != null) return;
      usePoll = true;
      pollId = window.setInterval(refreshNotifs, 30_000);
    };
    try {
      es = new EventSource("/v1/notifications/stream");
      es.addEventListener("notifications", (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as { items: NotificationItem[]; unread: number };
          setNotifs(data.items);
          setUnread(data.unread);
          setNotifState("ok");
        } catch {
          /* ignore bad frame */
        }
      });
      es.onerror = () => {
        es?.close();
        es = null;
        startPoll();
      };
    } catch {
      startPoll();
    }
    // Safety net even while SSE is up (e.g. missed frames).
    if (!usePoll) pollId = window.setInterval(refreshNotifs, 120_000);
    return () => {
      es?.close();
      if (pollId != null) window.clearInterval(pollId);
    };
  }, [mode, refreshNotifs]);

  useEffect(() => {
    if (bellOpen) refreshNotifs();
  }, [bellOpen, refreshNotifs]);

  // The notifications API is the source of truth; the home "needs attention" count is only the fallback
  // while it has not loaded (or failed), so a read notification never leaves a stale dot.
  const badge = notifState === "ok" ? unread : attentionCount;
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
  const bellLabel =
    badge > 0
      ? `${t("wsNotifications")}: ${notifState === "ok" ? t("notifUnread", { n: badge }) : t("wsAttentionCount", { n: badge })}`
      : t("wsNotifications");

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
          {badge > 0 && <span className="dot" aria-hidden="true" />}
        </button>
        <Popover open={bellOpen} onClose={() => setBellOpen(false)} anchorRef={bellRef} role="dialog" label={t("wsNotifications")} placement="bottom-end" className="dropdown">
          <div style={{ padding: "8px 10px 4px", fontSize: 13, display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
            <div>
              <strong>{t("wsNotifications")}</strong>
              <p className="muted tiny" style={{ margin: "2px 0 0" }} role="status">
                {notifState === "error" ? t("notifLoadFailed") : unread > 0 ? t("notifUnread", { n: unread }) : t("wsCaughtUp")}
              </p>
            </div>
            {unread > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ fontSize: 12, width: "auto", flexShrink: 0, flexDirection: "row" }}
                onClick={() => {
                  void workspaceApi.notifications.markRead({ all: true }).then(refreshNotifs, () => setNotifState("error"));
                }}
              >
                {t("notifMarkAll")}
              </button>
            )}
          </div>
          {notifState === "ok" && notifs.length === 0 && (
            <p className="muted tiny" style={{ margin: 0, padding: "8px 10px" }}>
              {t("notifEmpty")}
            </p>
          )}
          {notifs.slice(0, 12).map((n) => {
            const unreadItem = !n.read_at;
            return (
              <button
                key={n.id}
                type="button"
                className={unreadItem ? "notif-item" : "notif-item read"}
                onClick={() => {
                  setBellOpen(false);
                  if (unreadItem) void workspaceApi.notifications.markRead({ ids: [n.id] }).then(refreshNotifs, () => undefined);
                  router.push(notifHref(n, base ?? "/workspaces"));
                }}
              >
                {unreadItem && <span className="notif-dot" aria-hidden="true" />}
                <strong style={{ fontSize: 13 }}>
                  {unreadItem && <span className="sr-only">{t("notifUnread", { n: 1 })}: </span>}
                  {notifTitle(t, n)}
                </strong>
              </button>
            );
          })}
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
