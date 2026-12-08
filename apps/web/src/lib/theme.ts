"use client";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "./client-fetch";
import { THEME_KEY } from "./theme-init";

export type ThemeMode = "light" | "dark";

const EVENT = "boardora-theme-change";

export function readTheme(): ThemeMode {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

/** Set the DOM attribute and localStorage (does not call the server). */
export function applyTheme(mode: ThemeMode): void {
  document.documentElement.dataset.theme = mode;
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: mode }));
}

let synced = false;

/**
 * Current theme with a setter. `setTheme` applies instantly, then saves the preference
 * (PATCH /v1/me/prefs); a failed save keeps the local choice. The first caller per page load
 * also adopts the account preference (light/dark) so the choice follows the user across devices.
 */
export function useTheme(): { theme: ThemeMode; setTheme: (m: ThemeMode) => void; toggle: () => void } {
  const [theme, setThemeState] = useState<ThemeMode>("light");

  useEffect(() => {
    setThemeState(readTheme());
    const onChange = () => setThemeState(readTheme());
    window.addEventListener(EVENT, onChange);
    if (!synced) {
      synced = true;
      apiFetch<{ theme?: string }>("/v1/me/prefs")
        .then((p) => {
          if ((p.theme === "light" || p.theme === "dark") && p.theme !== readTheme()) applyTheme(p.theme);
        })
        .catch(() => {
          /* signed out or offline: keep the local theme */
        });
    }
    return () => window.removeEventListener(EVENT, onChange);
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    applyTheme(mode);
    apiFetch("/v1/me/prefs", { method: "PATCH", body: JSON.stringify({ theme: mode }) }).catch(() => {
      /* local choice stays; it will be saved next time */
    });
  }, []);

  const toggle = useCallback(() => setTheme(readTheme() === "dark" ? "light" : "dark"), [setTheme]);

  return { theme, setTheme, toggle };
}
