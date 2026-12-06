/** Deterministic avatar background from a string (email/name). AA white initials. */
const PALETTE = ["#0050B0", "#0A5C42", "#6B3A00", "#4A2D8C", "#0A5A6E", "#9B1C14"] as const;

export function avatarColor(seed: string): string {
  let h = 0;
  const s = seed.trim().toLowerCase();
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length]!;
}

export function avatarInitials(nameOrEmail: string): string {
  const raw = nameOrEmail.trim();
  if (!raw) return "?";
  const local = raw.includes("@") ? raw.split("@")[0]! : raw;
  const parts = local.split(/[.\s_-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
  return local.slice(0, 2).toUpperCase();
}

export function workspaceMonogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
  return name.trim().slice(0, 2).toUpperCase() || "WS";
}
