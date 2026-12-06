"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { workspaceApi } from "@/lib/api";
import { INVITE_ROLES, parseEmails, type InviteRole } from "@/lib/workspace";
import { btnGhost, btnPrimary, field } from "./ui";

type Props = { open: boolean; workspaceId: string; workspaceName: string; onClose: () => void; onSent: (n: number) => void };

/** Native <dialog>: focus trap, Esc and inert background come from the browser. */
export function InviteDialog({ open, workspaceId, workspaceName, onClose, onSent }: Props) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [raw, setRaw] = useState("");
  const [role, setRole] = useState<InviteRole>("editor");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const parsed = useMemo(() => parseEmails(raw), [raw]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const error = !touched ? null : parsed.tooMany ? t("tooMany") : parsed.valid.length === 0 && parsed.invalid.length === 0 ? t("noEmails") : null;
  const canSend = parsed.valid.length > 0 && !parsed.tooMany && parsed.invalid.length === 0;

  async function send() {
    setTouched(true);
    if (!canSend) return;
    setBusy(true);
    const r = await workspaceApi.invite(workspaceId, parsed.valid, role);
    setBusy(false);
    setRaw("");
    onSent(r.sent);
    onClose();
  }

  return (
    <dialog
      ref={ref} onClose={onClose} aria-labelledby={`${id}-t`}
      className="m-auto w-[min(32rem,calc(100vw-1.5rem))] rounded-lg border border-line bg-surface p-0 text-ink shadow-pop"
    >
      <div className="p-4 sm:p-6">
        <h2 id={`${id}-t`} className="text-xl font-semibold">{t("inviteTitle", { name: workspaceName })}</h2>
        <label htmlFor={`${id}-e`} className="mt-4 block font-medium">{t("emailsLabel")}</label>
        <textarea
          id={`${id}-e`} rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} onBlur={() => setTouched(true)}
          aria-describedby={`${id}-h ${id}-s`} className={`${field} mt-1 font-mono text-sm`} placeholder="name@example.com"
        />
        <p id={`${id}-h`} className="mt-1 text-sm text-muted">{t("emailsHelp")}</p>
        <div id={`${id}-s`} role="status" className="mt-1 min-h-5 space-y-1 text-sm">
          {error && <p className="text-danger">{error}</p>}
          {parsed.invalid.length > 0 && <p className="text-danger">{t("invalidEmails", { list: parsed.invalid.join(", ") })}</p>}
          {parsed.duplicates.length > 0 && <p className="text-muted">{t("duplicateEmails", { list: parsed.duplicates.join(", ") })}</p>}
        </div>
        <label htmlFor={`${id}-r`} className="mt-3 block font-medium">{t("roleLabel")}</label>
        <select id={`${id}-r`} value={role} onChange={(e) => setRole(e.target.value as InviteRole)} className={`${field} mt-1`}>
          {INVITE_ROLES.map((r) => <option key={r} value={r}>{t(`role_${r}` as const)}</option>)}
        </select>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={btnGhost} onClick={onClose}>{t("cancel")}</button>
          <button type="button" className={btnPrimary} disabled={busy || !canSend} onClick={send}>
            {t("sendInvites", { n: parsed.valid.length })}
          </button>
        </div>
      </div>
    </dialog>
  );
}
