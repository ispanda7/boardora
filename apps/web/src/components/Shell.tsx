"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";

/** Board / doc editors and package review are full-bleed tools, not site pages. */
function isToolSurface(pathname: string): boolean {
  if (/^\/workspaces\/[^/]+\/boards\/[^/]+$/.test(pathname)) return true;
  if (/^\/workspaces\/[^/]+\/docs\/[^/]+$/.test(pathname)) return true;
  if (/^\/workspaces\/[^/]+\/packages\/[^/]+$/.test(pathname) && !pathname.endsWith("/new")) return true;
  return false;
}

/** /workspaces, /workspaces/:id/... and /account draw their own chrome with AppShell. */
function ownsChrome(pathname: string): boolean {
  return pathname === "/workspaces" || pathname.startsWith("/workspaces/") || pathname === "/account";
}

/** Pre-sign-in pages: no app header, just the language button. */
function isBareRoute(pathname: string): boolean {
  return pathname.startsWith("/login") || pathname.startsWith("/join") || pathname.startsWith("/reset-password");
}

export function Shell({ children }: { children: ReactNode }) {
  const { t, lang, setLang } = useT();
  const pathname = usePathname() || "";
  const bare = isBareRoute(pathname);
  const tool = isToolSurface(pathname);

  const langBtn = (
    <button
      type="button"
      onClick={() => setLang(lang === "en" ? "th" : "en")}
      className="min-h-11 min-w-11 rounded-md border border-line bg-bg px-3 text-sm hover:bg-surface-2"
      aria-label={t("lang")}
    >
      {t("lang")}
    </button>
  );

  const skip = (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-on-primary"
    >
      Skip to content
    </a>
  );

  if (bare) {
    return (
      <>
        {skip}
        <div className="fixed right-4 top-4 z-40 md:right-8 md:top-8">{langBtn}</div>
        {children}
      </>
    );
  }

  if (tool) {
    return (
      <>
        {skip}
        <main id="main" className="tool-shell h-dvh max-h-dvh overflow-hidden bg-bg">
          {children}
        </main>
      </>
    );
  }

  // Workspace pages: AppShell (inside each page) renders the skip link, sidebar, top bar and <main id="main">.
  if (ownsChrome(pathname)) return <>{children}</>;

  return (
    <>
      {skip}
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2">
          <Link href="/workspaces" className="flex min-h-11 items-center gap-2 font-semibold">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/boardora-mark.svg" alt="" width={28} height={28} />
            {t("appName")}
          </Link>
          {langBtn}
        </div>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-4 py-6 sm:py-10">
        {children}
      </main>
    </>
  );
}
