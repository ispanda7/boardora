"use client";

import { useT } from "@/lib/i18n";
import type { CollabPeer } from "@/lib/collab-client";

/** One avatar chip per user (dedupe awareness by user id / email). */
export function PresenceAvatars({
  peers,
  fallbackEmail,
}: {
  peers: CollabPeer[];
  fallbackEmail?: string;
}) {
  const { t } = useT();
  const raw =
    peers.length > 0
      ? peers
      : fallbackEmail
        ? [{ clientId: 0, email: fallbackEmail, name: fallbackEmail.slice(0, 2).toUpperCase(), color: "#0050B0" }]
        : [];

  const seen = new Set<string>();
  const list: CollabPeer[] = [];
  for (const p of raw) {
    const keys = [p.userId ? `u:${p.userId}` : null, p.email ? `e:${p.email.toLowerCase()}` : null].filter(
      (k): k is string => !!k,
    );
    if (keys.length ? keys.some((k) => seen.has(k)) : seen.has(`c:${p.clientId}`)) continue;
    if (keys.length) for (const k of keys) seen.add(k);
    else seen.add(`c:${p.clientId}`);
    list.push(p);
  }

  return (
    <div className="tool-avatars" aria-label={t("toolCollaborators")}>
      {list.slice(0, 8).map((p) => (
        <span
          key={`${p.userId ?? p.email ?? p.name}-${p.clientId}`}
          title={p.email || p.name || t("toolYou")}
          style={{ background: p.color }}
        >
          {(p.name || "?").slice(0, 2).toUpperCase()}
        </span>
      ))}
    </div>
  );
}
