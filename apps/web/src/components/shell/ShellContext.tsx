"use client";
import { createContext, useContext } from "react";

export type ShellMode = "workspace" | "list";

/** A recent or starred object shown in the sidebar and the command palette. */
export type ShellItem = { type: string; id: string; title: string; href: string };
export type ShellCounts = { boards: number; docs: number; attention: number };
/** Workspace names known locally (used by the switcher and by list-mode search). */
export type ShellWorkspace = { id: string; name: string; role?: string };
export type ShellCrumb = { label: string; href?: string };

export type ShellContextValue = {
  mode: ShellMode;
  workspaceId?: string;
  workspaceName?: string;
  role?: string;
  /** null until known, so the sidebar does not show a misleading 0. */
  counts: ShellCounts | null;
  attentionCount: number;
  recent: ShellItem[];
  starred: ShellItem[];
  workspaces?: ShellWorkspace[];

  /** Command palette open state. */
  openPalette: boolean;
  setOpenPalette: (open: boolean) => void;

  /** Desktop rail collapse (persisted). Ignored on tablet/mobile and in list mode. */
  railCollapsed: boolean;
  setRailCollapsed: (collapsed: boolean) => void;
  toggleRail: () => void;

  /** Mobile navigation drawer. */
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;

  /** ≤800px: drawer + bottom tabs. */
  isMobile: boolean;
  /** ≤1024px: rail is forced. */
  isTablet: boolean;
};

export const ShellContext = createContext<ShellContextValue | null>(null);

export function useShell(): ShellContextValue {
  const c = useContext(ShellContext);
  if (!c) throw new Error("AppShell missing");
  return c;
}

/** For components that may render with or without AppShell around them. */
export function useOptionalShell(): ShellContextValue | null {
  return useContext(ShellContext);
}
