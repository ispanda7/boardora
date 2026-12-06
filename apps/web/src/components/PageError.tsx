"use client";
import { useT } from "@/lib/i18n";

/** Page-level load failure inside AppShell: message plus a retry. Nothing was changed. */
export function PageError({ title, body, onRetry }: { title?: string; body?: string; onRetry?: () => void }) {
  const { t } = useT();
  return (
    <div className="panel panel-pad" role="alert" style={{ maxWidth: 560 }}>
      <h1 style={{ margin: "0 0 8px", fontSize: 20, fontWeight: 650 }}>{title ?? t("errorTitle")}</h1>
      <p className="muted" style={{ margin: "0 0 14px", fontSize: 14 }}>
        {body ?? t("errorBody")}
      </p>
      {onRetry && (
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          {t("tryAgain")}
        </button>
      )}
    </div>
  );
}
