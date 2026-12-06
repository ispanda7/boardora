"use client";
import { useT, type Key } from "@/lib/i18n";
import { relativeTimeMeta } from "@/lib/relative-time";

type T = (k: Key, v?: Record<string, string | number>) => string;

/** "5m ago", "yesterday", "2026-11-28" from an ISO timestamp, in the current language. */
export function formatRelative(t: T, iso: string | Date, now: Date = new Date()): string {
  const m = relativeTimeMeta(iso, now);
  switch (m.kind) {
    case "just_now":
      return t("wsRelJustNow");
    case "minutes":
      return t("wsRelMinutes", { n: m.n ?? 0 });
    case "hours":
      return t("wsRelHours", { n: m.n ?? 0 });
    case "yesterday":
      return t("wsRelYesterday");
    case "days":
      return t("wsRelDays", { n: m.n ?? 0 });
    default:
      return m.date ?? "";
  }
}

/** For places that need the label as a string (inside a larger sentence or an aria-label). */
export function useFormatRelative(): (iso: string | Date) => string {
  const { t } = useT();
  return (iso) => formatRelative(t, iso);
}

/** Full timestamp for the tooltip, always in Asia/Bangkok. */
function fullStamp(iso: string | Date, lang: string): string {
  return new Intl.DateTimeFormat(lang === "th" ? "th-TH-u-ca-gregory" : "en-GB", {
    timeZone: "Asia/Bangkok",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(typeof iso === "string" ? new Date(iso) : iso);
}

export function RelativeTime({ at, now, className }: { at: string | Date; now?: Date; className?: string }) {
  const { t, lang } = useT();
  const date = typeof at === "string" ? new Date(at) : at;
  if (Number.isNaN(date.getTime())) return null;
  return (
    <time dateTime={date.toISOString()} title={fullStamp(date, lang)} className={className}>
      {formatRelative(t, date, now)}
    </time>
  );
}
