"use client";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useT } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import type { MemberRole } from "@/lib/workspace";
import { Popover } from "@/components/shell/Popover";

export type OverflowAction = "change_role" | "resend" | "copy_email" | "transfer" | "remove";

type Props = {
  email: string;
  myRole: MemberRole;
  /** Target member role (joined) or invite role. */
  targetRole?: MemberRole;
  pending?: boolean;
  disabled?: boolean;
  onAction: (action: OverflowAction) => void;
};

/**
 * Keyboard-accessible ⋯ menu for a member / invite row (mockup overflow-btn).
 */
export function MemberOverflowMenu({ email, myRole, targetRole, pending, disabled, onAction }: Props) {
  const { t } = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const btnRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const manage = can(myRole, "manage_members");
  const canTransfer = can(myRole, "transfer_ownership") && !pending && targetRole !== "owner";
  // Pending invites already have Resend / Revoke buttons in their row, so the menu only adds Copy email.
  const items: { id: OverflowAction; label: string; danger?: boolean }[] = [];
  if (manage && !pending && targetRole !== "owner") {
    items.push({ id: "change_role", label: t("memChangeRole") });
  }
  items.push({ id: "copy_email", label: t("memCopyEmail") });
  if (canTransfer) {
    items.push({ id: "transfer", label: t("memTransfer") });
  }
  if (manage && !pending && targetRole !== "owner") {
    items.push({ id: "remove", label: t("memRemoveItem"), danger: true });
  }

  const close = useCallback((focus = false) => {
    setOpen(false);
    if (focus) btnRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[idx]?.focus();
  }, [open, idx]);

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    if (!items.length) return;
    const stop = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (e.key === "ArrowDown") {
      stop();
      setIdx((i) => (i + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      stop();
      setIdx((i) => (i - 1 + items.length) % items.length);
    } else if (e.key === "Home") {
      stop();
      setIdx(0);
    } else if (e.key === "End") {
      stop();
      setIdx(items.length - 1);
    } else if (e.key === "Escape") {
      stop();
      close(true);
    }
  }

  if (disabled || items.length === 0) {
    return (
      <button
        type="button"
        className="overflow-btn"
        aria-label={t("memOverflowLabel", { email })}
        title={disabled ? t("memOwnerLocked") : undefined}
        disabled
      >
        <span aria-hidden="true">⋯</span>
      </button>
    );
  }

  return (
    <span className="role-menu-wrap">
      <button
        ref={btnRef}
        type="button"
        className="overflow-btn"
        aria-label={t("memOverflowLabel", { email })}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        onClick={() => {
          setIdx(0);
          setOpen((v) => !v);
        }}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      <Popover
        open={open}
        onClose={() => close(false)}
        anchorRef={btnRef}
        label={t("memOverflowLabel", { email })}
        placement="bottom-end"
        className="role-menu"
      >
        <div id={`${id}-menu`} tabIndex={-1} style={{ outline: "none" }} onKeyDown={onMenuKey}>
          {items.map((it, i) => (
            <button
              key={it.id}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={it.danger ? "danger-item" : undefined}
              onClick={() => {
                close(true);
                onAction(it.id);
              }}
              onMouseMove={() => idx !== i && setIdx(i)}
            >
              <strong>{it.label}</strong>
            </button>
          ))}
        </div>
      </Popover>
    </span>
  );
}
