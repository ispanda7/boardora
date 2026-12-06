import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource/inter-tight/400.css";
import "@fontsource/inter-tight/600.css";
import "@fontsource/ibm-plex-sans-thai/400.css";
import "@fontsource/ibm-plex-sans-thai/600.css";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = { title: "Boardora" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="light">
      <body className="min-h-dvh bg-bg text-ink antialiased">
        <I18nProvider>
          <Shell>{children}</Shell>
        </I18nProvider>
      </body>
    </html>
  );
}
