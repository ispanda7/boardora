"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { fetchHome, getCachedHome, homeToShellData, type WorkspaceHome } from "@/lib/shell-data";
import { CommandPalette } from "./CommandPalette";
import { isTypingTarget, useMediaQuery } from "./hooks";
import { IconMore, IconPlus, IconWorkspaces } from "./icons";
import { primaryNav } from "./nav";
import { Sidebar } from "./Sidebar";
import {
  ShellContext,
  useShell,
  type ShellContextValue,
  type ShellCounts,
  type ShellCrumb,
  type ShellItem,
  type ShellMode,
  type ShellWorkspace,
} from "./ShellContext";
import { canCreate, NewMenu, TopBar } from "./TopBar";

const RAIL_KEY = "boardora.railCollapsed";
/** Survives client-side navigations (each page mounts its own AppShell) so the rail does not flicker. */
let railMemo: boolean | null = null;

export type AppShellProps = {
  children: ReactNode;
  /** "workspace": a workspace's pages. "list": the all-workspaces page (rail only, no workspace nav). */
  mode: ShellMode;
  workspaceId?: string;
  workspaceName?: string;
  role?: string;
  counts?: ShellCounts;
  recent?: ShellItem[];
  starred?: ShellItem[];
  attentionCount?: number;
  /** Workspace names for the switcher and for list-mode search. */
  workspaces?: ShellWorkspace[];
  /** Breadcrumb after the workspace name. Defaults to the current section. */
  crumbs?: ShellCrumb[];
  /** Use the wide content column (1400px). */
  wide?: boolean;
};

/**
 * Workspace chrome: sidebar/rail, top bar, command palette, mobile tabs.
 * Wrap non-tool pages with it. Board, doc and package-review surfaces stay full-bleed and do not use it.
 *
 * In workspace mode, anything not passed as a prop (name, role, counts, recent, starred) is loaded
 * once from GET /v1/workspaces/:id/home.
 */
export function AppShell({
  children,
  mode,
  workspaceId,
  workspaceName,
  role,
  counts,
  recent,
  starred,
  attentionCount,
  workspaces,
  crumbs,
  wide,
}: AppShellProps) {
  const { t } = useT();
  const pathname = usePathname() || "";
  const isMobile = useMediaQuery("(max-width: 800px)");
  const isTablet = useMediaQuery("(max-width: 1024px)");

  const [railCollapsed, setRailState] = useState<boolean>(railMemo ?? false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openPalette, setPaletteState] = useState(false);

  // Rail preference.
  useEffect(() => {
    try {
      const v = localStorage.getItem(RAIL_KEY);
      if (v === "1" || v === "0") {
        railMemo = v === "1";
        setRailState(railMemo);
      }
    } catch {
      /* storage unavailable */
    }
  }, []);
  const railRef = useRef(railCollapsed);
  useEffect(() => {
    railRef.current = railCollapsed;
  }, [railCollapsed]);
  const setRailCollapsed = useCallback((v: boolean) => {
    railMemo = v;
    railRef.current = v;
    setRailState(v);
    try {
      localStorage.setItem(RAIL_KEY, v ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  }, []);
  const toggleRail = useCallback(() => setRailCollapsed(!railRef.current), [setRailCollapsed]);

  const setOpenPalette = useCallback((v: boolean) => {
    setPaletteState(v);
    if (v) setDrawerOpen(false);
  }, []);

  // Workspace data the page did not pass in.
  const wsMode = mode === "workspace" && !!workspaceId;
  const needsHome =
    wsMode &&
    (counts === undefined || recent === undefined || starred === undefined || workspaceName === undefined || role === undefined);
  const [homeRaw, setHome] = useState<WorkspaceHome | undefined>(() => (workspaceId ? getCachedHome(workspaceId) : undefined));
  const home = homeRaw && homeRaw.workspace.id === workspaceId ? homeRaw : undefined;
  useEffect(() => {
    if (!needsHome || !workspaceId) return;
    const ctrl = new AbortController();
    fetchHome(workspaceId, ctrl.signal)
      .then(setHome)
      .catch(() => {
        /* the shell still works without counts and recents */
      });
    return () => ctrl.abort();
  }, [needsHome, workspaceId]);
  const fromHome = useMemo(() => (home ? homeToShellData(home) : null), [home]);

  // Close the drawer on navigation and when leaving the mobile layout.
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!isMobile) setDrawerOpen(false);
  }, [isMobile]);

  // ⌘K / Ctrl+K opens the palette; [ toggles the rail.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteState((v) => !v);
        setDrawerOpen(false);
        return;
      }
      if (e.key === "[" && !e.metaKey && !e.ctrlKey && !e.altKey && !isTypingTarget(e.target)) {
        if (wsMode && !isTablet) {
          e.preventDefault();
          toggleRail();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [wsMode, isTablet, toggleRail]);

  const resolvedCounts = counts ?? fromHome?.counts ?? null;
  const ctx: ShellContextValue = {
    mode,
    workspaceId,
    workspaceName: workspaceName ?? home?.workspace.name,
    role: role ?? home?.workspace.my_role,
    counts: resolvedCounts,
    attentionCount: attentionCount ?? resolvedCounts?.attention ?? 0,
    recent: recent ?? fromHome?.recent ?? [],
    starred: starred ?? fromHome?.starred ?? [],
    workspaces,
    openPalette,
    setOpenPalette,
    railCollapsed,
    setRailCollapsed,
    toggleRail,
    drawerOpen,
    setDrawerOpen,
    isMobile,
    isTablet,
  };

  const cls = [
    "ws-app",
    mode === "list" ? "no-workspace" : "",
    mode === "workspace" && !isMobile && (railCollapsed || isTablet) ? "rail-collapsed" : "",
    isMobile && drawerOpen ? "drawer-open" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const behindDrawer = isMobile && drawerOpen;

  return (
    <ShellContext.Provider value={ctx}>
      <a className="skip" href="#main">
        {t("wsSkip")}
      </a>
      <div className={cls} id="app">
        <div className="ws-drawer-backdrop" aria-hidden="true" onClick={() => setDrawerOpen(false)} />
        <Sidebar />
        <div className="ws-main" inert={behindDrawer}>
          <TopBar crumbs={crumbs} />
          <main id="main" className={wide ? "ws-content wide" : "ws-content"} tabIndex={-1}>
            {children}
          </main>
        </div>
        <MobileNav inert={behindDrawer} />
      </div>
      <CommandPalette />
    </ShellContext.Provider>
  );
}

/** Bottom tab bar and the New button, both CSS-hidden above 800px. */
function MobileNav({ inert }: { inert: boolean }) {
  const { t } = useT();
  const sh = useShell();
  const pathname = usePathname() || "";
  const fabRef = useRef<HTMLButtonElement>(null);
  const [newOpen, setNewOpen] = useState(false);

  const moreButton = (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={sh.drawerOpen}
      aria-controls="ws-sidebar"
      onClick={() => sh.setDrawerOpen(true)}
    >
      <span className="ico" aria-hidden="true">
        <IconMore />
      </span>
      {t("wsMore")}
    </button>
  );

  const wsMode = sh.mode === "workspace" && !!sh.workspaceId;
  const showFab = wsMode && sh.isMobile && canCreate(sh.role);

  return (
    <>
      <nav className="ws-mobile-tabs" aria-label={t("wsMobileNav")} inert={inert}>
        {wsMode ? (
          primaryNav(sh.workspaceId!).map((item) => {
            const active = item.match(pathname);
            const Icon = item.icon;
            const alert = item.id === "review" && sh.attentionCount > 0;
            return (
              <Link key={item.id} href={item.href} className={active ? "active" : undefined} aria-current={active ? "page" : undefined}>
                <span className="ico" aria-hidden="true">
                  <Icon />
                </span>
                {t(item.id === "review" ? "wsReviewShort" : item.labelKey)}
                {alert && (
                  <>
                    <span className="tab-badge" aria-hidden="true" />
                    <span className="sr-only">{t("wsAttentionCount", { n: sh.attentionCount })}</span>
                  </>
                )}
              </Link>
            );
          })
        ) : (
          <>
            <Link href="/workspaces" className={pathname === "/workspaces" ? "active" : undefined} aria-current={pathname === "/workspaces" ? "page" : undefined}>
              <span className="ico" aria-hidden="true">
                <IconWorkspaces />
              </span>
              {t("workspaces")}
            </Link>
            <Link href="/workspaces#create">
              <span className="ico" aria-hidden="true">
                <IconPlus />
              </span>
              {t("wsNew")}
            </Link>
          </>
        )}
        {moreButton}
      </nav>
      {showFab && (
        <>
          <button
            ref={fabRef}
            type="button"
            className="ws-fab"
            aria-label={t("wsNew")}
            aria-haspopup="menu"
            aria-expanded={newOpen}
            inert={inert}
            onClick={() => setNewOpen((v) => !v)}
          >
            <IconPlus size={24} />
          </button>
          <NewMenu open={newOpen} onClose={() => setNewOpen(false)} anchorRef={fabRef} placement="top-end" />
        </>
      )}
    </>
  );
}
