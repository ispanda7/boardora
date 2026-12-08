"use client";

import { useEffect, useRef, useState } from "react";
import type { HocuspocusProvider } from "@hocuspocus/provider";
import type * as Y from "yjs";
import {
  createCollabSession,
  fetchCollabTicket,
  type CollabLiveState,
  type CollabPeer,
  type CollabTicket,
} from "@/lib/collab-client";

export function useCollab(docName: string | null) {
  const [ticket, setTicket] = useState<CollabTicket | null>(null);
  const [ydoc, setYdoc] = useState<Y.Doc | null>(null);
  const [provider, setProvider] = useState<HocuspocusProvider | null>(null);
  const [liveState, setLiveState] = useState<CollabLiveState>("connecting");
  const [peers, setPeers] = useState<CollabPeer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const destroyRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!docName) return;
    let cancelled = false;
    setError(null);
    setLiveState("connecting");
    fetchCollabTicket(docName)
      .then((t) => {
        if (cancelled) return;
        setTicket(t);
        const session = createCollabSession(t, {
          onLiveState: (s) => {
            if (!cancelled) setLiveState(s);
          },
          onPeers: (p) => {
            if (!cancelled) setPeers(p);
          },
        });
        destroyRef.current = session.destroy;
        setYdoc(session.ydoc);
        setProvider(session.provider);
      })
      .catch(() => {
        if (!cancelled) {
          setError("collab unavailable");
          setLiveState("offline");
        }
      });
    return () => {
      cancelled = true;
      destroyRef.current?.();
      destroyRef.current = null;
      setProvider(null);
      setYdoc(null);
    };
  }, [docName]);

  return {
    ticket,
    ydoc,
    provider,
    liveState,
    peers,
    readOnly: ticket?.readOnly ?? false,
    error,
    ready: !!provider && !!ydoc && !error,
  };
}
