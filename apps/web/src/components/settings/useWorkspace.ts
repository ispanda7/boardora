"use client";
import { useCallback, useEffect, useState } from "react";
import { workspaceApi, type Workspace } from "@/lib/api";

type State = { ws: Workspace | null | undefined; error: boolean };

/**
 * Loads one workspace for a settings page.
 * `ws` is undefined while loading and null when the workspace is missing or not visible to the user.
 * `reload` refreshes in place (no loading flash); `retry` goes back to the loading state first.
 */
export function useWorkspace(id: string) {
  const [state, setState] = useState<State>({ ws: undefined, error: false });

  const reload = useCallback(async () => {
    try {
      const ws = await workspaceApi.get(id);
      setState({ ws, error: false });
    } catch {
      setState((s) => ({ ...s, error: true }));
    }
  }, [id]);

  useEffect(() => {
    let live = true;
    setState({ ws: undefined, error: false });
    workspaceApi
      .get(id)
      .then((ws) => live && setState({ ws, error: false }))
      .catch(() => live && setState((s) => ({ ...s, error: true })));
    return () => {
      live = false;
    };
  }, [id]);

  const retry = useCallback(() => {
    setState({ ws: undefined, error: false });
    void reload();
  }, [reload]);

  /** Local, optimistic edit of the loaded workspace. */
  const update = useCallback((fn: (w: Workspace) => Workspace) => {
    setState((s) => (s.ws ? { ...s, ws: fn(s.ws) } : s));
  }, []);

  return { ws: state.ws, error: state.error, reload, retry, update };
}
