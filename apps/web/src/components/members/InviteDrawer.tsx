"use client";
import { useEffect, useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { useT } from "@/lib/i18n";
import { workspaceApi } from "@/lib/api";
import {
  appendChipInput,
  chipsHaveErrors,
  validChipEmails,
  type EmailChip,
} from "@/lib/email-chips";
import { INVITE_ROLES, LINK_INVITE_ROLES, MAX_INVITES_PER_BATCH, type InviteRole, type LinkInviteRole } from "@/lib/workspace";
import { IconClose } from "@/components/shell/icons";
import { useFocusTrap } from "@/components/shell/hooks";
import type { InviteLink } from "@/lib/api";

type Props = {
  open: boolean;
  workspaceId: string;
  workspaceName: string;
  /** Emails that already joined. Typing one of them marks the chip as "already a member". */
  memberEmails: string[];
  onClose: () => void;
  /** Called after the API accepted at least one invite. The page shows the toast and closes the drawer. */
  onSent: (r: { sent: number; skipped: string[] }) => void;
};

/**
 * Invite drawer: right-hand panel on desktop, full screen on mobile (`.invite-drawer`).
 * Focus is trapped and returned to the Invite button on close; Esc and a click on the dim area close it.
 * Mounted fresh on every open, so the form never carries stale chips.
 */
export function InviteDrawer(props: Props) {
  if (!props.open) return null;
  return <DrawerBody {...props} />;
}

function DrawerBody({ workspaceId, workspaceName, memberEmails, onClose, onSent }: Props) {
  const { t } = useT();
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [chips, setChips] = useState<EmailChip[]>([]);
  const [text, setText] = useState("");
  const [role, setRole] = useState<InviteRole>("editor");
  const [message, setMessage] = useState("");
  const [linkOn, setLinkOn] = useState(false);
  const [linkRole, setLinkRole] = useState<LinkInviteRole>("viewer");
  const [inviteLink, setInviteLink] = useState<InviteLink | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkNote, setLinkNote] = useState("");
  const [copy, setCopy] = useState<"" | "ok" | "fail">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useFocusTrap(panelRef, true, { onEscape: onClose, initialFocus: () => inputRef.current });

  // Keep the page behind the drawer from scrolling.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const valid = validChipEmails(chips);
  const hasErrors = chipsHaveErrors(chips);
  const tooMany = valid.length > MAX_INVITES_PER_BATCH;
  // Text still in the input counts: send() commits and validates it first.
  const canSend = !busy && (valid.length > 0 || text.trim() !== "") && !hasErrors && !tooMany;
  const reason = (c: EmailChip) =>
    c.error === "invalid" ? t("memChipInvalid") : c.error === "duplicate" ? t("memChipDuplicate") : t("memChipMember");
  const errorChips = chips.filter((c) => c.error);
  const errId = `${id}-err`;

  function commit(raw: string) {
    if (!raw.trim()) return;
    setChips((c) => appendChipInput(c, raw, memberEmails));
    setText("");
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === "," || e.key === ";") {
      e.preventDefault();
      commit(text);
    } else if (e.key === "Backspace" && text === "" && chips.length) {
      setChips((c) => c.slice(0, -1));
    }
  }

  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text");
    if (!pasted) return;
    e.preventDefault();
    commit(`${text}${pasted}`);
  }

  async function copyLink() {
    if (!inviteLink?.url) return;
    try {
      await navigator.clipboard.writeText(inviteLink.url);
      setCopy("ok");
    } catch {
      setCopy("fail");
    }
    window.setTimeout(() => setCopy(""), 2500);
  }

  /** Revokes the link made in this session. Returns false (and shows an error) if the server refused. */
  async function revokeCurrent(): Promise<boolean> {
    if (!inviteLink?.id) return true;
    try {
      await workspaceApi.revokeInviteLink(workspaceId, inviteLink.id);
      return true;
    } catch {
      setError(t("memActionFailed"));
      return false;
    }
  }

  /** Switch on = create a reusable link; switch off or Revoke = revoke it. */
  async function toggleInviteLink() {
    setLinkBusy(true);
    setError("");
    setLinkNote("");
    try {
      if (linkOn) {
        if (!(await revokeCurrent())) return;
        setInviteLink(null);
        setLinkOn(false);
        setLinkNote(t("memInviteLinkRevoked"));
        return;
      }
      setInviteLink(await workspaceApi.createInviteLink(workspaceId, linkRole));
      setLinkOn(true);
    } catch {
      setError(t("memInviteLinkFailed"));
    } finally {
      setLinkBusy(false);
    }
  }

  /** A link's role is fixed when it is made, so changing the role revokes the old link and issues a new one. */
  async function changeLinkRole(next: LinkInviteRole) {
    if (next === linkRole) return;
    setLinkBusy(true);
    setError("");
    setCopy("");
    try {
      const fresh = await workspaceApi.createInviteLink(workspaceId, next);
      const old = inviteLink;
      setInviteLink(fresh);
      setLinkRole(next);
      if (old?.id) await workspaceApi.revokeInviteLink(workspaceId, old.id).catch(() => undefined);
    } catch {
      setError(t("memInviteLinkFailed"));
    } finally {
      setLinkBusy(false);
    }
  }

  async function send() {
    // Anything still typed counts: commit it, then validate the whole list.
    const all = text.trim() ? appendChipInput(chips, text, memberEmails) : chips;
    setChips(all);
    setText("");
    const emails = validChipEmails(all);
    if (!emails.length || chipsHaveErrors(all) || emails.length > MAX_INVITES_PER_BATCH) return;
    setBusy(true);
    setError("");
    try {
      const r = await workspaceApi.invite(workspaceId, emails, role, message);
      if (r.sent > 0) onSent(r);
      else setError(t("memInviteFailed"));
    } catch {
      setError(t("memInviteFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={panelRef} className="drawer invite-drawer" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
        <header>
          <h2 id={`${id}-title`}>{t("inviteTitle", { name: workspaceName })}</h2>
          <button type="button" className="icon-btn" aria-label={t("close")} onClick={onClose}>
            <IconClose size={18} />
          </button>
        </header>

        <div className="body">
          {error && (
            <div role="alert" className="drawer-alert">
              {error}
            </div>
          )}

          <label className="lbl" htmlFor={`${id}-email`}>
            {t("emailsLabel")}
          </label>
          <div className="chip-input">
            {chips.map((c, i) => (
              <span key={`${i}-${c.value}`} className={c.error ? "mail-chip err" : "mail-chip"}>
                {c.error && <span aria-hidden="true">!</span>}
                {c.value}
                {c.error && <span className="sr-only">{`: ${reason(c)}`}</span>}
                <button
                  type="button"
                  aria-label={t("memChipRemove", { email: c.value })}
                  onClick={() => {
                    setChips((all) => all.filter((_, k) => k !== i));
                    inputRef.current?.focus();
                  }}
                >
                  ×
                </button>
              </span>
            ))}
            <input
              ref={inputRef}
              id={`${id}-email`}
              type="text"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              value={text}
              placeholder={chips.length ? "" : t("memChipPlaceholder")}
              aria-label={chips.length ? t("memChipAdd") : undefined}
              aria-invalid={hasErrors || undefined}
              aria-describedby={`${id}-help ${errId}`}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
              onPaste={onPaste}
              onBlur={() => commit(text)}
            />
          </div>
          <p id={`${id}-help`} className="help" style={{ margin: "4px 0 0" }}>
            {t("emailsHelp")}
          </p>
          <div id={errId} role="status" aria-live="polite">
            {errorChips.map((c, i) => (
              <p key={`${i}-${c.value}`} className="field-err">
                {c.value} · {reason(c)}
              </p>
            ))}
            {tooMany && <p className="field-err">{t("tooMany")}</p>}
          </div>

          <div className="lbl" id={`${id}-role`} style={{ marginTop: 14 }}>
            {t("roleLabel")}
          </div>
          <div className="role-cards" role="radiogroup" aria-labelledby={`${id}-role`}>
            {INVITE_ROLES.map((r) => (
              <label key={r} className={role === r ? "role-card on" : "role-card"}>
                <input type="radio" name={`${id}-role`} value={r} checked={role === r} onChange={() => setRole(r)} />
                <div>
                  <strong>{t(`role_${r}` as const)}</strong>
                  <span>{t(`memRoleDesc_${r}` as const)}</span>
                </div>
              </label>
            ))}
          </div>

          <label className="lbl" htmlFor={`${id}-msg`} style={{ marginTop: 14 }}>
            {t("memMessage")} <span className="muted" style={{ fontWeight: 400 }}>{t("memOptional")}</span>
          </label>
          <textarea
            id={`${id}-msg`}
            className="field"
            rows={2}
            style={{ minHeight: 56, resize: "vertical" }}
            value={message}
            placeholder={t("memMessagePlaceholder")}
            onChange={(e) => setMessage(e.target.value)}
          />

          <div className="toggle-row">
            <div>
              <strong id={`${id}-link-l`} style={{ fontSize: 13 }}>
                {t("memInviteLinkOn")}
              </strong>
              <div id={`${id}-link-h`} className="tiny muted">
                {t("memLinkHelp")}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={linkOn}
              aria-labelledby={`${id}-link-l`}
              aria-describedby={`${id}-link-h`}
              className={linkOn ? "toggle" : "toggle off"}
              disabled={linkBusy}
              onClick={() => void toggleInviteLink()}
            />
          </div>
          {linkOn && inviteLink && (
            <>
              <label className="lbl" htmlFor={`${id}-link-role`} style={{ marginTop: 8 }}>
                {t("memInviteLinkRole")}
              </label>
              <select
                id={`${id}-link-role`}
                className="field"
                value={linkRole}
                disabled={linkBusy}
                onChange={(e) => void changeLinkRole(e.target.value as LinkInviteRole)}
              >
                {LINK_INVITE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`role_${r}` as const)}
                  </option>
                ))}
              </select>
              <div className="row" style={{ marginTop: 8, flexWrap: "nowrap" }}>
                <input
                  className="field"
                  readOnly
                  value={inviteLink.url}
                  aria-label={t("memLinkLabel")}
                  style={{ fontSize: 12, flex: 1, minWidth: 0 }}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <button type="button" className="btn btn-ghost btn-sm" onClick={copyLink}>
                  {copy === "ok" ? t("memLinkCopied") : t("memLinkCopy")}
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={linkBusy}
                  onClick={() => void toggleInviteLink()}
                >
                  {t("memInviteLinkRevoke")}
                </button>
              </div>
            </>
          )}
          <p role="status" className="field-err" style={{ minHeight: 0 }}>
            {copy === "fail" ? t("memLinkCopyFailed") : ""}
          </p>
          <span className="sr-only" role="status">
            {linkBusy ? t("memInviteLinkCreating") : copy === "ok" ? t("memLinkCopied") : linkNote}
          </span>
          {linkNote && !linkOn && (
            <p className="tiny muted" aria-hidden="true" style={{ margin: "4px 0 0" }}>
              {linkNote}
            </p>
          )}
        </div>

        <footer>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {t("cancel")}
          </button>
          <button type="button" className="btn btn-primary" disabled={!canSend} onClick={send}>
            {busy ? t("memSending") : valid.length > 0 ? t("sendInvites", { n: valid.length }) : t("memSendInvites")}
          </button>
        </footer>
      </div>
    </div>
  );
}
