"use client";

import { HocuspocusProvider } from "@hocuspocus/provider";
import * as Y from "yjs";
import { avatarColor, avatarInitials } from "./avatar-color";
import { apiFetch } from "./client-fetch";

export type CollabTicket = {
  ticket: string;
  url: string;
  doc: string;
  readOnly: boolean;
  user: { id: string; email: string; name: string; color: string };
};

export type CollabLiveState = "connecting" | "live" | "reconnecting" | "offline";

export type CollabPeer = {
  clientId: number;
  userId?: string;
  email?: string;
  name: string;
  color: string;
  pointer?: { x: number; y: number } | null;
  selectedElementIds?: string[];
};

export async function fetchCollabTicket(doc: string): Promise<CollabTicket> {
  return apiFetch<CollabTicket>(`/v1/collab/ticket?doc=${encodeURIComponent(doc)}`);
}

export function createCollabSession(
  ticket: CollabTicket,
  handlers: {
    onLiveState?: (s: CollabLiveState) => void;
    onPeers?: (peers: CollabPeer[]) => void;
  } = {},
): { ydoc: Y.Doc; provider: HocuspocusProvider; destroy: () => void } {
  const ydoc = new Y.Doc();
  let live: CollabLiveState = "connecting";
  const setLive = (s: CollabLiveState) => {
    live = s;
    handlers.onLiveState?.(s);
  };
  setLive("connecting");

  const provider = new HocuspocusProvider({
    url: ticket.url,
    name: ticket.doc,
    document: ydoc,
    token: ticket.ticket,
    onStatus: ({ status }) => {
      if (status === "connected") setLive(live === "reconnecting" ? "live" : "connecting");
      else if (status === "connecting") setLive(live === "live" || live === "reconnecting" ? "reconnecting" : "connecting");
      else setLive("offline");
    },
    onSynced: () => setLive("live"),
    onConnect: () => setLive("live"),
    onDisconnect: () => setLive("reconnecting"),
    onClose: () => setLive("offline"),
    onAuthenticationFailed: () => setLive("offline"),
  });

  provider.setAwarenessField("user", {
    id: ticket.user.id,
    email: ticket.user.email,
    name: ticket.user.name || avatarInitials(ticket.user.email),
    color: ticket.user.color || avatarColor(ticket.user.email),
  });

  const emitPeers = () => {
    const states = provider.awareness?.getStates() ?? new Map();
    const peers: CollabPeer[] = [];
    states.forEach((state, clientId) => {
      const u = (state as { user?: CollabPeer & { id?: string } }).user;
      if (!u) return;
      if (u.id && u.id === ticket.user.id && clientId === provider.awareness?.clientID) return;
      peers.push({
        clientId,
        userId: u.id,
        email: u.email,
        name: u.name || avatarInitials(u.email || "?"),
        color: u.color || avatarColor(u.email || u.name || "?"),
        pointer: (state as { pointer?: { x: number; y: number } | null }).pointer ?? null,
        selectedElementIds: (state as { selectedElementIds?: string[] }).selectedElementIds,
      });
    });
    // Always include self first. PresenceAvatars dedupes by userId so multi-tab
    // sessions of the same person collapse to one chip (carets still use awareness).
    const self: CollabPeer = {
      clientId: provider.awareness?.clientID ?? 0,
      userId: ticket.user.id,
      email: ticket.user.email,
      name: ticket.user.name,
      color: ticket.user.color,
    };
    handlers.onPeers?.([self, ...peers]);
  };

  provider.awareness?.on("change", emitPeers);
  emitPeers();

  return {
    ydoc,
    provider,
    destroy: () => {
      provider.awareness?.off("change", emitPeers);
      provider.destroy();
      ydoc.destroy();
    },
  };
}
