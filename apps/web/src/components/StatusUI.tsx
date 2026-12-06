"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { btnGhost, btnPrimary } from "./ui";

export function LoadingState({ title, label }: { title?: string; label?: string }) {
  const { t } = useT();
  return (
    <div aria-busy="true" aria-live="polite">
      {title ? <h1 className="text-2xl font-semibold">{title}</h1> : null}
      <p className="mt-2 text-muted">{label ?? t("loadingGeneric")}</p>
      <div className="mt-4 h-6 w-2/5 max-w-xs animate-pulse rounded-md bg-gradient-to-r from-[#eef2f6] via-[#e4e9f0] to-[#eef2f6] bg-[length:200%_100%]" />
      <div className="mt-3 h-18 animate-pulse rounded-md bg-gradient-to-r from-[#eef2f6] via-[#e4e9f0] to-[#eef2f6] bg-[length:200%_100%]" />
      <div className="mt-3 h-18 animate-pulse rounded-md bg-gradient-to-r from-[#eef2f6] via-[#e4e9f0] to-[#eef2f6] bg-[length:200%_100%]" />
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="mt-6 max-w-md rounded-lg border border-line bg-surface p-5 shadow-card">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-2 text-muted">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title,
  body,
  onRetry,
  backHref = "/workspaces",
}: {
  title?: string;
  body?: string;
  onRetry?: () => void;
  backHref?: string;
}) {
  const { t } = useT();
  return (
    <div>
      <h1 className="text-2xl font-semibold">{title ?? t("errorTitle")}</h1>
      <div role="alert" className="mt-3 rounded-[10px] border border-[#F5B5B0] bg-[#FEECEC] px-4 py-3 text-[#7A1C15]">
        {body ?? t("errorBody")}
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        {onRetry ? (
          <button type="button" className={btnPrimary} onClick={onRetry}>
            {t("tryAgain")}
          </button>
        ) : null}
        <Link href={backHref} className={btnGhost}>
          {t("back")}
        </Link>
      </div>
    </div>
  );
}
