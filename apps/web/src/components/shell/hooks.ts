"use client";
import { useCallback, useEffect, useRef, useSyncExternalStore, type RefObject } from "react";

/** SSR-safe media query. Server and first client render report `false`. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (cb: () => void) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function focusableIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.closest("[inert]") && el.getClientRects().length > 0,
  );
}

/** True when a key press came from somewhere the user is typing. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

/**
 * Keeps Tab inside `ref` while `active`, moves focus in on activation, restores it on
 * deactivation, and calls `onEscape` for Esc. Keys that come from a shell popover
 * (rendered in a portal) are left to the popover.
 */
export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  opts: { onEscape?: () => void; initialFocus?: () => HTMLElement | null } = {},
) {
  const onEscapeRef = useRef(opts.onEscape);
  const initialRef = useRef(opts.initialFocus);
  useEffect(() => {
    onEscapeRef.current = opts.onEscape;
    initialRef.current = opts.initialFocus;
  });

  useEffect(() => {
    if (!active) return;
    const root = ref.current;
    if (!root) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const first = initialRef.current?.() ?? focusableIn(root)[0] ?? root;
    if (first === root && !root.hasAttribute("tabindex")) root.setAttribute("tabindex", "-1");
    first.focus();

    const inPopover = (el: Element | null) => !!el?.closest("[data-shell-popover]");

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (e.defaultPrevented || inPopover(document.activeElement)) return;
        e.preventDefault();
        onEscapeRef.current?.();
        return;
      }
      if (e.key !== "Tab") return;
      const list = focusableIn(root);
      if (list.length === 0) {
        e.preventDefault();
        return;
      }
      const current = document.activeElement;
      if (!current || !root.contains(current)) {
        if (inPopover(current)) return;
        e.preventDefault();
        list[0]!.focus();
        return;
      }
      const firstEl = list[0]!;
      const lastEl = list[list.length - 1]!;
      if (e.shiftKey && current === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && current === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (previous && document.contains(previous)) previous.focus();
    };
  }, [active, ref]);
}
