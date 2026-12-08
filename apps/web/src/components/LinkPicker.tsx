"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { refApi } from "@/lib/refs-api";
import { matchTargets, type Target } from "@/lib/references";
import { btnGhost, field } from "./ui";

/** Native <dialog> (focus trap + Esc). Type to filter, Enter picks the first match, Arrow Down moves into the list. */
export function LinkPicker({ open, workspaceId, onPick, onClose, hint }: { open: boolean; workspaceId: string; onPick: (t: Target) => void; onClose: () => void; hint?: string }) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const [all, setAll] = useState<Target[]>([]);
  const [q, setQ] = useState("");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { setQ(""); d.showModal(); refApi.targets(workspaceId).then(setAll); }
    if (!open && d.open) d.close();
  }, [open, workspaceId]);

  const shown = useMemo(() => matchTargets(all, q).slice(0, 50), [all, q]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby={`${id}-t`} className="m-auto w-[min(32rem,calc(100vw-1.5rem))] rounded-lg border border-line bg-surface p-0 text-ink shadow-pop">
      <div className="p-4 sm:p-6">
        <h2 id={`${id}-t`} className="text-xl font-semibold">{t("pickerTitle")}</h2>
        {hint ? <p className="mt-1 text-sm text-muted">{hint}</p> : null}
        <label htmlFor={`${id}-q`} className="mt-3 block font-medium">{t("pickerSearch")}</label>
        <input id={`${id}-q`} autoFocus value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" aria-describedby={`${id}-c`} className={`${field} mt-1`}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); if (shown[0]) onPick(shown[0]); }
            if (e.key === "ArrowDown") { e.preventDefault(); list.current?.querySelector("button")?.focus(); }
          }} />
        <p id={`${id}-c`} role="status" className="mt-1 min-h-5 text-sm text-muted">{shown.length ? t("pickerCount", { n: shown.length }) : t("pickerNone")}</p>
        <ul ref={list} className="mt-1 max-h-72 space-y-1 overflow-auto"
          onKeyDown={(e) => {
            const btns = [...(list.current?.querySelectorAll("button") ?? [])];
            const i = btns.indexOf(document.activeElement as HTMLButtonElement);
            if (e.key === "ArrowDown") { e.preventDefault(); btns[Math.min(i + 1, btns.length - 1)]?.focus(); }
            if (e.key === "ArrowUp") { e.preventDefault(); if (i <= 0) (document.getElementById(`${id}-q`) as HTMLElement).focus(); else btns[i - 1]?.focus(); }
          }}>
          {shown.map((s) => (
            <li key={s.ref.object_id}>
              <button type="button" onClick={() => onPick(s)} className="flex min-h-11 w-full flex-col items-start rounded-md border border-line px-3 py-1 text-left hover:bg-surface-2">
                <span className="font-medium">{s.label}</span>
                <span className="text-sm text-muted">{s.ref.type === "board" ? t("pickerBoard") : t("pickerDoc")} · {s.container}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-end"><button type="button" className={btnGhost} onClick={onClose}>{t("cancel")}</button></div>
      </div>
    </dialog>
  );
}
