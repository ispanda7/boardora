"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import { avatarColor, avatarInitials, workspaceMonogram } from "@/lib/avatar-color";
import { workspaceApi } from "@/lib/api";
import { useTheme } from "@/lib/theme";
import { useT, type Key } from "@/lib/i18n";
import { CAPS } from "@/lib/permissions";
import { DEMO } from "@/lib/seed-ids";
import { useFocusTrap } from "./hooks";
import {
  IconAccount,
  IconBoardSmall,
  IconChevronDown,
  IconClose,
  IconDocLines,
  IconLogout,
  IconPlus,
  IconSidebar,
  IconStar,
  IconWorkspaces,
  type IconProps,
} from "./icons";
import { primaryNav, settingsNav, workspaceBase } from "./nav";
import { Popover } from "./Popover";
import { useShell, type ShellItem, type ShellWorkspace } from "./ShellContext";

const MAX_GROUP = 5;

/** Role label via the existing role_* keys; unknown roles fall back to the raw value. */
function useRoleLabel() {
  const { t } = useT();
  return (role: string | undefined): string => {
    if (!role) return "";
    return role in CAPS ? t(`role_${role}` as Key) : role;
  };
}

function NavLink({
  href,
  icon: Icon,
  label,
  active,
  count,
  alertCount,
  className,
  onNavigate,
  compact,
}: {
  href: string;
  icon: (p: IconProps) => ReactElement;
  label: string;
  active?: boolean;
  count?: number | null;
  alertCount?: number;
  className?: string;
  onNavigate: () => void;
  /** When labels are CSS-hidden (rail / mobile closed), expose an accessible name. */
  compact?: boolean;
}) {
  const { t } = useT();
  const parts = [label];
  if (count != null) parts.push(String(count));
  if (alertCount && alertCount > 0) parts.push(t("wsAttentionCount", { n: alertCount }));
  const name = parts.join(", ");
  const cls = [active ? "active" : "", className ?? ""].filter(Boolean).join(" ") || undefined;
  return (
    <Link
      href={href}
      className={cls}
      aria-current={active ? "page" : undefined}
      aria-label={compact ? name : undefined}
      title={label}
      onClick={onNavigate}
    >
      <span className="ico" aria-hidden="true">
        <Icon />
      </span>
      <span>{label}</span>
      {count != null && <span className="count">{count}</span>}
      {alertCount != null && alertCount > 0 && <span className="badge alert">{alertCount}</span>}
    </Link>
  );
}

function ItemLinks({ items, starred, onNavigate }: { items: ShellItem[]; starred?: boolean; onNavigate: () => void }) {
  return (
    <>
      {items.slice(0, MAX_GROUP).map((it) => (
        <Link key={`${it.type}:${it.id}`} href={it.href} className="recent-item" title={it.title} onClick={onNavigate}>
          <span className={starred ? "ico star" : "ico"} aria-hidden="true">
            {starred ? <IconStar filled /> : it.type === "doc" ? <IconDocLines /> : <IconBoardSmall />}
          </span>
          <span>{it.title}</span>
        </Link>
      ))}
    </>
  );
}

let meCache: { id: string; email: string } | null = null;

export function Sidebar() {
  const { t, lang, setLang } = useT();
  const sh = useShell();
  const roleLabel = useRoleLabel();
  const pathname = usePathname() || "";
  const router = useRouter();
  const uid = useId();
  const { theme, toggle: toggleTheme } = useTheme();

  const asideRef = useRef<HTMLElement>(null);
  const switchRef = useRef<HTMLButtonElement>(null);
  const userRef = useRef<HTMLButtonElement>(null);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);

  const { mode, workspaceId, workspaceName, role } = sh;
  const isWorkspace = mode === "workspace" && !!workspaceId;
  const trapActive = sh.isMobile && sh.drawerOpen;
  const closeDrawer = () => sh.setDrawerOpen(false);
  // List mode uses .no-workspace (icon rail); tablet/rail-collapsed/mobile-closed also hide labels.
  const compactNav = !isWorkspace || sh.railCollapsed || sh.isTablet || (sh.isMobile && !sh.drawerOpen);

  useFocusTrap(asideRef, trapActive, { onEscape: closeDrawer });

  // Workspaces for the switcher: local list when given, else fetched on first open.
  const [fetched, setFetched] = useState<ShellWorkspace[] | null>(null);
  const list = sh.workspaces ?? fetched;
  useEffect(() => {
    if (!switchOpen || sh.workspaces || fetched) return;
    let cancelled = false;
    workspaceApi
      .list()
      .then((ws) => !cancelled && setFetched(ws.map((w) => ({ id: w.id, name: w.name, role: w.my_role }))))
      .catch(() => !cancelled && setFetched([]));
    return () => {
      cancelled = true;
    };
  }, [switchOpen, sh.workspaces, fetched]);

  const [me, setMe] = useState(meCache);
  useEffect(() => {
    let cancelled = false;
    workspaceApi.me().then((m) => {
      meCache = m;
      if (!cancelled) setMe(m);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const go = (path: string) => {
    setSwitchOpen(false);
    setUserOpen(false);
    closeDrawer();
    router.push(path);
  };

  async function signOut() {
    setSignOutFailed(false);
    try {
      const r = await workspaceApi.logout();
      setUserOpen(false);
      closeDrawer();
      if (r?.end_session_url) {
        window.location.href = r.end_session_url;
        return;
      }
    } catch {
      setSignOutFailed(true);
      return;
    }
    router.push(`/login/${workspaceId ?? DEMO.wsDesign}`);
  }

  const toggleLang = () => setLang(lang === "en" ? "th" : "en");
  const otherCode = lang === "en" ? "TH" : "EN";
  const themeNow = theme === "dark" ? t("themeDark") : t("themeLight");
  const themeNext = theme === "dark" ? t("themeLight") : t("themeDark");
  const email = me?.email ?? "";
  const userSeed = email || "you";

  const name = workspaceName ?? "";
  const label = isWorkspace ? workspaceName || t("workspaces") : t("wsAppNav");
  const labelledBy = `${uid}-recent`;
  const starredId = `${uid}-starred`;
  const settingsId = `${uid}-settings`;

  return (
    <aside
      id="ws-sidebar"
      ref={asideRef}
      className="ws-sidebar"
      aria-label={label}
      role={trapActive ? "dialog" : undefined}
      aria-modal={trapActive || undefined}
      inert={sh.isMobile && !sh.drawerOpen}
    >
      <div className="ws-sidebar-inner">
        <div className="mobile-only" style={{ display: "flex", justifyContent: "flex-end", padding: "6px 6px 0" }}>
          <button type="button" className="icon-btn" aria-label={t("wsCloseNav")} onClick={closeDrawer}>
            <IconClose size={18} />
          </button>
        </div>

        {isWorkspace ? (
          <>
            <button
              ref={switchRef}
              type="button"
              className="ws-switcher"
              aria-haspopup="menu"
              aria-expanded={switchOpen}
              aria-label={compactNav ? `${t("wsSwitchWorkspace")}: ${name || t("loadingGeneric")}` : undefined}
              title={`${t("wsSwitchWorkspace")}: ${name || ""}`}
              onClick={() => setSwitchOpen((v) => !v)}
            >
              <span className="mono" style={{ background: avatarColor(name || workspaceId!) }} aria-hidden="true">
                {name ? workspaceMonogram(name) : "…"}
              </span>
              <span className="meta">
                <strong>{name || "…"}</strong>
                <span>{roleLabel(role)}</span>
              </span>
              <span className="chev" aria-hidden="true">
                <IconChevronDown size={16} />
              </span>
            </button>
            <Popover
              open={switchOpen}
              onClose={() => setSwitchOpen(false)}
              anchorRef={switchRef}
              label={t("wsSwitchWorkspace")}
              className="switcher-menu open"
            >
              <div role="presentation" className="muted tiny" style={{ padding: "6px 10px 4px", fontWeight: 600 }}>
                {t("wsSwitchWorkspace")}
              </div>
              {list === null ? (
                <div role="presentation" className="muted tiny" style={{ padding: "6px 10px" }}>
                  {t("loadingGeneric")}
                </div>
              ) : (
                list.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={w.id === workspaceId}
                    onClick={() => go(workspaceBase(w.id))}
                  >
                    <span className="av sm" style={{ background: avatarColor(w.name) }} aria-hidden="true">
                      {workspaceMonogram(w.name)}
                    </span>
                    <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{w.name}</span>
                    {w.id === workspaceId && <span aria-hidden="true">✓</span>}
                  </button>
                ))
              )}
              <div className="div" role="separator" />
              <button type="button" role="menuitem" onClick={() => go("/workspaces")}>
                <IconWorkspaces size={16} />
                {t("wsAllWorkspaces")}
              </button>
              <button type="button" role="menuitem" onClick={() => go("/workspaces#create")}>
                <IconPlus size={16} />
                {t("wsCreateWorkspace")}
              </button>
            </Popover>
          </>
        ) : (
          <Link href="/workspaces" className="ws-switcher" aria-label={compactNav ? `${t("appName")}: ${t("wsAllWorkspaces")}` : undefined} onClick={closeDrawer} style={{ textDecoration: "none", color: "inherit" }}>
            <span className="mono" style={{ background: "#0A0F1C", padding: 0, overflow: "hidden" }} aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/boardora-mark.svg" alt="" width={32} height={32} style={{ display: "block", borderRadius: 8 }} />
            </span>
            <span className="meta">
              <strong>{t("appName")}</strong>
              <span>{t("wsAllWorkspaces")}</span>
            </span>
          </Link>
        )}

        <nav className="ws-nav" aria-label={t("wsPrimaryNav")}>
          {isWorkspace ? (
            <>
              {primaryNav(workspaceId!).map((item) => (
                <NavLink
                  key={item.id}
                  href={item.href}
                  icon={item.icon}
                  label={t(item.labelKey)}
                  active={item.match(pathname)}
                  count={item.id === "boards" ? sh.counts?.boards : item.id === "docs" ? sh.counts?.docs : undefined}
                  alertCount={item.id === "review" ? sh.attentionCount : undefined}
                  onNavigate={closeDrawer}
                  compact={compactNav}
                />
              ))}

              {sh.recent.length > 0 && (
                <div className="group" role="group" aria-labelledby={labelledBy}>
                  <div className="ws-nav-label" id={labelledBy}>
                    {t("wsRecent")}
                  </div>
                  <ItemLinks items={sh.recent} onNavigate={closeDrawer} />
                </div>
              )}
              {sh.starred.length > 0 && (
                <div className="group" role="group" aria-labelledby={starredId}>
                  <div className="ws-nav-label" id={starredId}>
                    {t("wsStarred")}
                  </div>
                  <ItemLinks items={sh.starred} starred onNavigate={closeDrawer} />
                </div>
              )}

              <div className="ws-settings-group" role="group" aria-labelledby={settingsId}>
                <div className="ws-nav-label" id={settingsId}>
                  {t("wsSettings")}
                </div>
                {settingsNav(workspaceId!).map((item) => (
                  <NavLink
                    key={item.id}
                    href={item.href}
                    icon={item.icon}
                    label={t(item.labelKey)}
                    active={item.match(pathname)}
                    onNavigate={closeDrawer}
                    compact={compactNav}
                  />
                ))}
              </div>

              {!sh.isTablet && (
                <button
                  type="button"
                  className="nav-item"
                  aria-expanded={!sh.railCollapsed}
                  aria-controls="ws-sidebar"
                  aria-keyshortcuts="["
                  aria-label={compactNav ? (sh.railCollapsed ? t("wsExpandRail") : t("wsCollapseRail")) : undefined}
                  title={`${sh.railCollapsed ? t("wsExpandRail") : t("wsCollapseRail")} ([)`}
                  onClick={sh.toggleRail}
                >
                  <span className="ico" aria-hidden="true">
                    <IconSidebar />
                  </span>
                  <span>{sh.railCollapsed ? t("wsExpandRail") : t("wsCollapseRail")}</span>
                </button>
              )}
            </>
          ) : (
            <>
              <NavLink
                href="/workspaces"
                icon={IconWorkspaces}
                label={t("workspaces")}
                active={pathname === "/workspaces"}
                onNavigate={closeDrawer}
                compact={compactNav}
              />
              <NavLink href="/workspaces#create" icon={IconPlus} label={t("wsCreateWorkspace")} onNavigate={closeDrawer} compact={compactNav} />
            </>
          )}
        </nav>

        <div className="ws-user">
          <button
            ref={userRef}
            type="button"
            className="av"
            style={{ background: avatarColor(userSeed), border: 0, padding: 0, cursor: "pointer" }}
            aria-haspopup="menu"
            aria-expanded={userOpen}
            aria-label={`${email ? avatarInitials(email) : ""} ${t("wsAccountMenu")}${email ? `: ${email}` : ""}`.trim()}
            title={email || t("wsAccount")}
            onClick={() => setUserOpen((v) => !v)}
          >
            {email ? avatarInitials(email) : <IconAccount size={16} />}
          </button>
          <span className="meta">
            <strong>{t("wsYou")}</strong>
            <span>{email}</span>
          </span>
          <button type="button" className="lang" aria-label={`${lang.toUpperCase()} — ${t("wsLanguage")}`} onClick={toggleLang}>
            {lang.toUpperCase()}
          </button>
          <Popover
            open={userOpen}
            onClose={() => setUserOpen(false)}
            anchorRef={userRef}
            label={t("wsAccountMenu")}
            placement="top-start"
            className="switcher-menu open"
          >
            <div role="presentation" style={{ padding: "6px 10px 4px" }}>
              <strong style={{ fontSize: 13 }}>{t("wsYou")}</strong>
              {email && <div className="muted tiny">{email}</div>}
            </div>
            <button type="button" role="menuitem" aria-label={`${t("wsLanguage")}: ${t("lang")}`} onClick={toggleLang}>
              <span style={{ flex: 1 }}>{t("wsLanguage")}</span>
              <span aria-hidden="true" style={{ fontWeight: 600 }}>
                {lang.toUpperCase()} → {otherCode}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              aria-label={`${t("accountTheme")}: ${themeNow} → ${themeNext}`}
              onClick={toggleTheme}
            >
              <span style={{ flex: 1 }}>{t("accountTheme")}</span>
              <span aria-hidden="true" style={{ fontWeight: 600 }}>
                {themeNow} → {themeNext}
              </span>
            </button>
            <button type="button" role="menuitem" onClick={() => go("/account")}>
              <IconAccount size={16} />
              {t("accountSettings")}
            </button>
            <div className="div" role="separator" />
            <button type="button" role="menuitem" onClick={signOut}>
              <IconLogout size={16} />
              {t("wsSignOut")}
            </button>
            {signOutFailed && (
              <p role="alert" className="field-err" style={{ margin: "4px 10px 6px" }}>
                {t("wsSignOutFailed")}
              </p>
            )}
          </Popover>
        </div>
      </div>
    </aside>
  );
}
