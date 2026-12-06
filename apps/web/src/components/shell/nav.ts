import type { ReactElement } from "react";
import type { Key } from "@/lib/i18n";
import {
  IconBoards,
  IconDocs,
  IconHome,
  IconMembers,
  IconPackage,
  IconSettings,
  IconSignIn,
  type IconProps,
} from "./icons";

export type ShellNavItem = {
  id: string;
  href: string;
  labelKey: Key;
  icon: (p: IconProps) => ReactElement;
  match: (pathname: string) => boolean;
};

export function workspaceBase(id: string): string {
  return `/workspaces/${id}`;
}

function norm(p: string): string {
  return p.length > 1 ? p.replace(/\/+$/, "") : p;
}

const under = (p: string, prefix: string) => p === prefix || p.startsWith(`${prefix}/`);

export function primaryNav(id: string): ShellNavItem[] {
  const base = workspaceBase(id);
  return [
    { id: "home", href: base, labelKey: "wsHome", icon: IconHome, match: (p) => norm(p) === base },
    { id: "boards", href: `${base}/boards`, labelKey: "wsBoards", icon: IconBoards, match: (p) => under(p, `${base}/boards`) },
    { id: "docs", href: `${base}/docs`, labelKey: "wsDocs", icon: IconDocs, match: (p) => under(p, `${base}/docs`) },
    {
      id: "review",
      href: `${base}/packages/new`,
      labelKey: "wsReview",
      icon: IconPackage,
      match: (p) => under(p, `${base}/packages`) || under(p, `${base}/runs`),
    },
  ];
}

export function settingsNav(id: string): ShellNavItem[] {
  const base = workspaceBase(id);
  return [
    { id: "members", href: `${base}/settings/members`, labelKey: "wsMembers", icon: IconMembers, match: (p) => under(p, `${base}/settings/members`) },
    {
      id: "signin",
      href: `${base}/settings/sign-in`,
      labelKey: "wsSignIn",
      icon: IconSignIn,
      match: (p) => under(p, `${base}/settings/sign-in`) || under(p, `${base}/auth`),
    },
    { id: "settings", href: `${base}/settings`, labelKey: "wsWorkspaceSettings", icon: IconSettings, match: (p) => norm(p) === `${base}/settings` },
  ];
}

/** Label for the current page, used as the last breadcrumb when a page passes none. */
export function currentLabelKey(workspaceId: string | undefined, pathname: string): Key {
  if (!workspaceId) return "workspaces";
  const hit = [...primaryNav(workspaceId), ...settingsNav(workspaceId)].find((i) => i.match(pathname));
  return hit?.labelKey ?? "wsHome";
}
