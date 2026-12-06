"use client";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export type FilterOption<V extends string> = { value: V; label: string };

/**
 * Menu-button + listbox filter (no native <select>), same interaction model as RoleDropdown:
 * Enter/Space/Up/Down open; Up/Down/Home/End move; Enter/Space choose; Esc closes and returns
 * focus to the button; typing jumps to the next option that starts with the typed letters.
 * Options take real focus (roving), so screen readers announce each one as it is reached.
 */
export function FilterDropdown<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  /** Accessible name, e.g. "Filter by role". The current choice is appended for screen readers. */
  label: string;
  value: V;
  options: FilterOption<V>[];
  onChange: (v: V) => void;
}) {
  const id = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const optRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const typed = useRef({ text: "", timer: 0 as unknown as ReturnType<typeof setTimeout> });
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(selectedIndex);
  const current = options[selectedIndex];

  const openMenu = useCallback(
    (index = selectedIndex) => {
      setActive(index);
      setOpen(true);
    },
    [selectedIndex],
  );
  const closeMenu = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) btnRef.current?.focus();
  }, []);

  // Roving focus: whenever the active option changes, move DOM focus to it.
  useEffect(() => {
    if (open) optRefs.current[active]?.focus({ preventScroll: false });
  }, [open, active]);

  // Outside press closes without stealing focus.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => {
    const t = typed.current;
    return () => clearTimeout(t.timer);
  }, []);

  function choose(i: number) {
    const o = options[i];
    if (o) onChange(o.value);
    closeMenu(true);
  }

  function onButtonKey(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openMenu(e.key === "ArrowUp" ? options.length - 1 : selectedIndex);
    }
  }

  function onListKey(e: KeyboardEvent<HTMLDivElement>) {
    const n = options.length;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((a) => (a + 1) % n);
        return;
      case "ArrowUp":
        e.preventDefault();
        setActive((a) => (a - 1 + n) % n);
        return;
      case "Home":
        e.preventDefault();
        setActive(0);
        return;
      case "End":
        e.preventDefault();
        setActive(n - 1);
        return;
      case "Escape":
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
        return;
      case "Tab":
        closeMenu(false);
        return;
      default:
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== " ") {
      const t = typed.current;
      clearTimeout(t.timer);
      t.text += e.key.toLowerCase();
      t.timer = setTimeout(() => {
        t.text = "";
      }, 700);
      const from = t.text.length === 1 ? active + 1 : active;
      for (let k = 0; k < n; k++) {
        const i = (from + k) % n;
        if (options[i]!.label.toLowerCase().startsWith(t.text)) {
          setActive(i);
          break;
        }
      }
    }
  }

  return (
    <div className="filter-menu-wrap" ref={wrapRef}>
      <button
        ref={btnRef}
        type="button"
        className="filter-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={`${label}: ${current?.label ?? ""}`}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={onButtonKey}
      >
        {current?.label}
        <span className="chev" aria-hidden="true">
          ▾
        </span>
      </button>
      {open && (
        <div id={`${id}-list`} className="filter-menu open" role="listbox" aria-label={label} onKeyDown={onListKey}>
          {options.map((o, i) => {
            const selected = o.value === value;
            return (
              <button
                key={o.value}
                ref={(el) => {
                  optRefs.current[i] = el;
                }}
                type="button"
                role="option"
                aria-selected={selected}
                tabIndex={-1}
                onClick={() => choose(i)}
                onMouseMove={() => active !== i && setActive(i)}
              >
                {o.label}
                {selected && (
                  <span aria-hidden="true" style={{ marginInlineStart: "auto" }}>
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
