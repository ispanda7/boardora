"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n";

export default function NotFound() {
  const { t } = useT();
  return (
    <div className="empty-hero" role="status" style={{ margin: "48px auto", maxWidth: 480 }}>
      <p className="eyebrow" style={{ marginBottom: 8, color: "var(--sn-text-muted)", fontSize: 12, fontWeight: 650 }}>
        404
      </p>
      <h1 style={{ margin: "0 0 8px", fontSize: 24, fontWeight: 650 }}>{t("notFoundTitle")}</h1>
      <p className="muted" style={{ margin: "0 0 16px", fontSize: 14 }}>
        {t("notFoundBody")}
      </p>
      <Link className="btn btn-primary" href="/workspaces">
        {t("backToWorkspaces")}
      </Link>
    </div>
  );
}
