"use client";

import { useEffect } from "react";
import { useT } from "@/lib/i18n";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="empty-hero" role="alert" style={{ margin: "48px auto", maxWidth: 480 }}>
      <p className="eyebrow" style={{ marginBottom: 8, color: "var(--sn-text-muted)", fontSize: 12, fontWeight: 650 }}>
        500
      </p>
      <h1 style={{ margin: "0 0 8px", fontSize: 24, fontWeight: 650 }}>{t("serverErrorTitle")}</h1>
      <p className="muted" style={{ margin: "0 0 16px", fontSize: 14 }}>
        {t("serverErrorBody")}
      </p>
      <button type="button" className="btn btn-primary" onClick={() => reset()}>
        {t("tryAgain")}
      </button>
    </div>
  );
}
