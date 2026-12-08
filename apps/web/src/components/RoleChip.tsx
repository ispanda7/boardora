"use client";
import type { CSSProperties } from "react";
import { useT, type Key } from "@/lib/i18n";
import { CAPS } from "@/lib/permissions";

/** Chip class per role: owner/admin accented, viewer/commenter muted. */
export function roleChipClass(role: string | undefined): string {
  if (role === "owner" || role === "admin") return "chip chip-owner";
  if (role === "viewer" || role === "commenter") return "chip chip-muted";
  return "chip";
}

/** Role label via the existing role_* keys; an unknown role falls back to the raw value. */
export function RoleChip({ role, className, style }: { role: string | undefined; className?: string; style?: CSSProperties }) {
  const { t } = useT();
  if (!role) return null;
  const label = role in CAPS ? t(`role_${role}` as Key) : role;
  return (
    <span className={[roleChipClass(role), className].filter(Boolean).join(" ")} style={style}>
      {label}
    </span>
  );
}
