"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n";

export function WorkspaceSubnav({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const pathname = usePathname() || "";
  const base = `/workspaces/${workspaceId}`;
  const items = [
    { href: base, label: t("home"), match: (p: string) => p === base },
    { href: `${base}/boards`, label: t("boards"), match: (p: string) => p.includes("/boards") },
    { href: `${base}/docs`, label: t("docs"), match: (p: string) => p.includes("/docs") },
    { href: `${base}/packages/new`, label: t("packageNav"), match: (p: string) => p.includes("/packages") || p.includes("/runs") },
    { href: `${base}/auth`, label: t("settingsNav"), match: (p: string) => p.includes("/auth") },
  ];
  return (
    <nav aria-label={t("workspaces")} className="mb-5 mt-4 flex flex-wrap gap-2">
      {items.map((it) => {
        const active = it.match(pathname);
        return (
          <Link
            key={it.href}
            href={it.href}
            className={`inline-flex min-h-10 items-center rounded-full border px-3 text-sm ${
              active ? "border-primary bg-surface-2 font-semibold text-primary-text" : "border-line bg-white text-ink"
            }`}
          >
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
