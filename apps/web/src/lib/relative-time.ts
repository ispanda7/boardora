/** Asia/Bangkok-aware relative time and day grouping helpers. */

const BANGKOK = "Asia/Bangkok";

export function bangkokParts(iso: string | Date, now = new Date()): { y: number; m: number; d: number; hh: number; mm: number } {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: BANGKOK,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(d).filter((p) => p.type !== "literal").map((p) => [p.type, p.value]));
  void now;
  return {
    y: Number(parts.year),
    m: Number(parts.month),
    d: Number(parts.day),
    hh: Number(parts.hour),
    mm: Number(parts.minute),
  };
}

export function dayKeyBangkok(iso: string | Date): string {
  const p = bangkokParts(iso);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

export type RelativeKind = "just_now" | "minutes" | "hours" | "yesterday" | "days" | "date";

export function relativeTimeMeta(iso: string | Date, now = new Date()): { kind: RelativeKind; n?: number; time?: string; date?: string } {
  const then = typeof iso === "string" ? new Date(iso) : iso;
  const diffMs = now.getTime() - then.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return { kind: "just_now" };
  if (mins < 60) return { kind: "minutes", n: mins };
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    const today = dayKeyBangkok(now);
    const that = dayKeyBangkok(then);
    if (today === that) return { kind: "hours", n: hours };
  }
  const todayKey = dayKeyBangkok(now);
  const yest = new Date(now.getTime() - 86_400_000);
  const yestKey = dayKeyBangkok(yest);
  const thatKey = dayKeyBangkok(then);
  const p = bangkokParts(then);
  const time = `${String(p.hh).padStart(2, "0")}:${String(p.mm).padStart(2, "0")}`;
  if (thatKey === yestKey) return { kind: "yesterday", time };
  const days = Math.floor(diffMs / 86_400_000);
  if (days < 7) return { kind: "days", n: days, time };
  return { kind: "date", date: thatKey === todayKey ? time : thatKey, time };
}

export function groupByDay<T extends { at: string }>(items: T[]): Array<{ day: string; items: T[] }> {
  const map = new Map<string, T[]>();
  for (const it of items) {
    const k = dayKeyBangkok(it.at);
    const list = map.get(k) ?? [];
    list.push(it);
    map.set(k, list);
  }
  return [...map.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([day, grouped]) => ({ day, items: grouped }));
}
