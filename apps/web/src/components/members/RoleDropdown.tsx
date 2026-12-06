"use client";
import { useCallback, useEffect, useId, useReducer, useRef, type KeyboardEvent } from "react";
import { useT } from "@/lib/i18n";
import { initialRoleMenu, roleMenuReducer } from "@/lib/role-menu";
import { INVITE_ROLES, type InviteRole, type MemberRole } from "@/lib/workspace";
import { Popover } from "@/components/shell/Popover";

type Props = {
  /** Current role. Leave out for the bulk picker (no role is "current"). */
  value?: MemberRole;
  /** Member this menu acts on. Used for accessible names. Leave out for the bulk picker. */
  email?: string;
  /** "chip" is the in-row role button; "bulk" is the Change role button in the bulk bar. */
  variant?: "chip" | "bulk";
  /** Locks the control and shows this text in a tooltip above it (owner rows). */
  lockedReason?: string;
  /** Plain text instead of a control, for people who cannot change roles. */
  readOnly?: boolean;
  onSelect: (role: InviteRole) => void;
  /** Adds the separated "Remove from workspace" item. The caller confirms. */
  onRemove?: () => void;
};

/**
 * Role picker: menu button that opens a role menu.
 *
 * Keyboard: Enter / Space / Down / Up open the menu on the current role; Up / Down / Home / End move;
 * Enter or Space chooses; Esc closes and returns focus to the button; Tab closes. Typing filters the
 * roles (roleMenuReducer "filter"), Backspace edits the text. Items take real focus (roving).
 *
 * Owner is never offered: the server only assigns the roles in INVITE_ROLES, so ownership stays put.
 * The menu is a `menu` with `menuitemradio` roles plus one `menuitem` action (Remove), which is why it
 * is not a listbox like the filters.
 */
export function RoleDropdown({ value, email, variant = "chip", lockedReason, readOnly, onSelect, onRemove }: Props) {
  const { t } = useT();
  const id = useId();
  const [st, dispatch] = useReducer(roleMenuReducer, undefined, initialRoleMenu);
  const btnRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const hasRemove = !!onRemove && st.filter === "";
  const total = st.options.length + (hasRemove ? 1 : 0);
  const roleLabel = value ? t(`role_${value}` as const) : t("memChangeRole");

  const open = useCallback(() => {
    dispatch({ type: "open" });
    const at = value ? INVITE_ROLES.indexOf(value as InviteRole) : 0;
    dispatch({ type: "setIndex", index: Math.max(0, at) });
  }, [value]);
  const close = useCallback((returnFocus: boolean) => {
    dispatch({ type: "close" });
    if (returnFocus) btnRef.current?.focus();
  }, []);

  // Roving focus: follow the reducer's active index (or the menu body when nothing matches).
  useEffect(() => {
    if (!st.open) return;
    (itemRefs.current[st.activeIndex] ?? bodyRef.current)?.focus();
  }, [st.open, st.activeIndex, st.options]);

  function activate(index: number) {
    const role = st.options[index];
    close(true);
    if (role) {
      if (role !== value) onSelect(role);
    } else onRemove?.();
  }

  function onTriggerKey(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      open();
      if (e.key === "ArrowUp") dispatch({ type: "setIndex", index: INVITE_ROLES.length + (onRemove ? 1 : 0) - 1 });
    }
  }

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    const stop = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    switch (e.key) {
      case "ArrowDown":
        stop();
        if (total) dispatch({ type: "setIndex", index: (st.activeIndex + 1) % total });
        return;
      case "ArrowUp":
        stop();
        if (total) dispatch({ type: "setIndex", index: (st.activeIndex - 1 + total) % total });
        return;
      case "Home":
        stop();
        dispatch({ type: "home" });
        return;
      case "End":
        stop();
        if (total) dispatch({ type: "setIndex", index: total - 1 });
        return;
      case "Escape":
        stop();
        close(true);
        return;
      case "Backspace":
        if (st.filter) {
          stop();
          dispatch({ type: "filter", q: st.filter.slice(0, -1) });
        }
        return;
      case "Enter":
      case " ":
        // Items are buttons: the native click does the choosing. With nothing focused, do nothing.
        if (total === 0) stop();
        return;
      default:
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== " ") {
      stop();
      dispatch({ type: "filter", q: st.filter + e.key });
    }
  }

  if (readOnly) return <span>{roleLabel}</span>;

  const chev = (
    <span aria-hidden="true">
      {" "}
      ▾
    </span>
  );

  if (lockedReason) {
    const tipId = `${id}-tip`;
    return (
      <span className="tip-wrap">
        <span className="tip" id={tipId} role="tooltip">
          {lockedReason}
        </span>
        <button
          type="button"
          className="role-btn locked"
          aria-disabled="true"
          aria-describedby={tipId}
          onClick={(e) => e.preventDefault()}
        >
          {roleLabel}
          {chev}
        </button>
      </span>
    );
  }

  const bulk = variant === "bulk";
  const menuLabel = email ? t("memRoleMenuLabel", { email }) : t("memChangeRole");

  return (
    <span className="role-menu-wrap">
      <button
        ref={btnRef}
        type="button"
        className={bulk ? "btn btn-ghost btn-sm" : "role-btn"}
        aria-haspopup="menu"
        aria-expanded={st.open}
        aria-label={email ? `${roleLabel}. ${t("changeRole", { email })}` : undefined}
        onClick={() => (st.open ? close(false) : open())}
        onKeyDown={onTriggerKey}
      >
        {roleLabel}
        {chev}
      </button>
      <Popover
        open={st.open}
        onClose={() => close(false)}
        anchorRef={btnRef}
        label={menuLabel}
        placement={bulk ? "top-start" : "bottom-start"}
        className="role-menu"
      >
        <div ref={bodyRef} tabIndex={-1} style={{ outline: "none" }} onKeyDown={onMenuKey}>
          {st.options.map((r, i) => {
            const checked = r === value;
            return (
              <button
                key={r}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                tabIndex={-1}
                onClick={() => activate(i)}
                onMouseMove={() => st.activeIndex !== i && dispatch({ type: "setIndex", index: i })}
              >
                <strong>
                  {t(`role_${r}` as const)}
                  {checked && (
                    <i aria-hidden="true" style={{ fontStyle: "normal" }}>
                      {" "}
                      ✓
                    </i>
                  )}
                </strong>
                <span>{t(`memRoleDesc_${r}` as const)}</span>
              </button>
            );
          })}
          {st.options.length === 0 && (
            <p role="status" className="muted tiny" style={{ margin: 0, padding: "8px 10px" }}>
              {t("memNoRoleMatch", { q: st.filter })}
            </p>
          )}
          {hasRemove && (
            <>
              <div className="div" role="separator" />
              <button
                ref={(el) => {
                  itemRefs.current[st.options.length] = el;
                }}
                type="button"
                role="menuitem"
                className="danger-item"
                tabIndex={-1}
                onClick={() => activate(st.options.length)}
                onMouseMove={() => st.activeIndex !== st.options.length && dispatch({ type: "setIndex", index: st.options.length })}
              >
                <strong>{t("memRemoveItem")}</strong>
                <span>{t("memRemoveItemDesc")}</span>
              </button>
            </>
          )}
        </div>
      </Popover>
    </span>
  );
}
