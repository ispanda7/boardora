"use client";
import { useEffect, useId, useRef } from "react";
import { useT } from "@/lib/i18n";
import { btnGhost, btnPrimary } from "./ui";

export function ConfirmDialog({ open, title, body, confirmLabel, onConfirm, onCancel }: {
  open: boolean; title: string; body: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void;
}) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onCancel} aria-labelledby={`${id}-t`} aria-describedby={`${id}-b`}
      className="m-auto w-[min(28rem,calc(100vw-1.5rem))] rounded-lg border border-line bg-surface p-0 text-ink shadow-pop">
      <div className="p-4 sm:p-6">
        <h2 id={`${id}-t`} className="text-xl font-semibold">{title}</h2>
        <p id={`${id}-b`} className="mt-2 text-muted">{body}</p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {/* Cancel is first in focus order and the default: the safe choice. */}
          <button type="button" autoFocus className={btnGhost} onClick={onCancel}>{t("cancel")}</button>
          <button type="button" className={btnPrimary} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </dialog>
  );
}
