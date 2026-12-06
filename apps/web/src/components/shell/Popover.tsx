"use client";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

export type Placement = "bottom-start" | "bottom-end" | "top-start" | "top-end";

type Props = {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
  /** Accessible name. */
  label: string;
  /** "menu" gets arrow-key navigation over [role^=menuitem]; "dialog" is a plain non-modal popover. */
  role?: "menu" | "dialog";
  placement?: Placement;
  className?: string;
  children: ReactNode;
};

const ITEM = '[role^="menuitem"]:not([disabled])';

/**
 * Portal-based popover. The sidebar clips overflow, so menus render in <body>
 * with fixed coordinates computed from the anchor. Esc and outside click close it;
 * Esc returns focus to the anchor.
 */
export function Popover({ open, onClose, anchorRef, label, role = "menu", placement = "bottom-start", className, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ position: "fixed", visibility: "hidden", zIndex: 90, outline: "none" });

  const reposition = useCallback(() => {
    const anchor = anchorRef.current;
    const menu = ref.current;
    if (!anchor || !menu) return;
    const r = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth;
    const mh = menu.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(8, Math.min(placement.endsWith("end") ? r.right - mw : r.left, vw - mw - 8));
    const top = placement.startsWith("bottom")
      ? Math.max(8, Math.min(r.bottom + 4, vh - mh - 8))
      : Math.max(8, r.top - mh - 4);
    setStyle((prev) =>
      prev.left === left && prev.top === top && prev.visibility === "visible"
        ? prev
        : { position: "fixed", left, top, right: "auto", bottom: "auto", zIndex: 90, outline: "none", visibility: "visible" },
    );
  }, [anchorRef, placement]);

  useLayoutEffect(() => {
    if (!open) return;
    reposition();
    const menu = ref.current;
    const ro = typeof ResizeObserver !== "undefined" && menu ? new ResizeObserver(reposition) : null;
    if (ro && menu) ro.observe(menu);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, reposition]);

  // Move focus in on open.
  useEffect(() => {
    if (!open) return;
    const menu = ref.current;
    if (!menu) return;
    const target = role === "menu" ? menu.querySelector<HTMLElement>(ITEM) : null;
    (target ?? menu).focus({ preventScroll: true });
  }, [open, role]);

  // Outside press closes without stealing focus.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (!t) return;
      if (ref.current?.contains(t) || anchorRef.current?.contains(t)) return;
      onClose();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open, onClose, anchorRef]);

  if (!open) return null;

  const closeAndReturn = () => {
    onClose();
    anchorRef.current?.focus();
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeAndReturn();
      return;
    }
    if (role === "menu" && e.key === "Tab") {
      // Leave the menu; default Tab then moves on from the anchor.
      onClose();
      anchorRef.current?.focus();
      return;
    }
    if (role !== "menu") return;
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>(ITEM) ?? []);
    if (items.length === 0) return;
    const i = items.indexOf(document.activeElement as HTMLElement);
    let next = -1;
    if (e.key === "ArrowDown") next = i < 0 ? 0 : (i + 1) % items.length;
    else if (e.key === "ArrowUp") next = i <= 0 ? items.length - 1 : i - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next >= 0) {
      e.preventDefault();
      items[next]!.focus();
    }
  };

  return createPortal(
    <div
      ref={ref}
      role={role}
      aria-label={label}
      tabIndex={-1}
      data-shell-popover=""
      className={className}
      style={style}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>,
    document.body,
  );
}
