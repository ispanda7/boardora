"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { useT, type Key } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import type { MemberRole } from "@/lib/workspace";
import { AppShell } from "@/components/shell/AppShell";
import { workspaceBase } from "@/components/shell/nav";

export type SettingsSection = "general" | "members" | "sign-in" | "danger";

const ITEMS: { id: SettingsSection; path: string; label: Key; ownerOnly?: boolean; danger?: boolean }[] = [
  { id: "general", path: "", label: "setGeneral" },
  { id: "members", path: "/members", label: "wsMembers" },
  { id: "sign-in", path: "/sign-in", label: "wsSignIn", ownerOnly: true },
  { id: "danger", path: "/danger", label: "setDanger", ownerOnly: true, danger: true },
];

/**
 * Workspace settings frame: AppShell + the left settings sub-list (General, Members, Sign-in methods,
 * Danger zone) + a body column. Sections that need owner rights are hidden once the role is known
 * to be lower (the pages and the server still check).
 */
export function SettingsLayout({
  workspaceId,
  active,
  workspaceName,
  role,
  children,
}: {
  workspaceId: string;
  active: SettingsSection;
  workspaceName?: string;
  role?: MemberRole;
  children: ReactNode;
}) {
  const { t } = useT();
  const base = `${workspaceBase(workspaceId)}/settings`;
  const current = ITEMS.find((i) => i.id === active)!;
  const owner = role ? can(role, "manage_members") : true;

  return (
    <AppShell
      mode="workspace"
      workspaceId={workspaceId}
      workspaceName={workspaceName}
      role={role}
      wide
      crumbs={[{ label: t("wsSettings"), href: base }, { label: t(current.label) }]}
    >
      <div className="settings-layout">
        <nav className="settings-nav" aria-label={t("wsSettings")}>
          {ITEMS.filter((i) => !i.ownerOnly || owner || i.id === active).map((i) => {
            const on = i.id === active;
            const cls = [on ? "active" : "", i.danger ? "danger" : ""].filter(Boolean).join(" ") || undefined;
            return (
              <Link key={i.id} href={`${base}${i.path}`} className={cls} aria-current={on ? "page" : undefined}>
                {t(i.label)}
              </Link>
            );
          })}
        </nav>
        <div className="settings-body">{children}</div>
      </div>
    </AppShell>
  );
}
