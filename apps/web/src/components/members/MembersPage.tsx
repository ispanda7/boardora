"use client";
/**
 * Members v2 (design/mockups/07-members-v2*.html).
 *
 * Role mapping, mockup -> app roles (one to one now): Owner, Admin, Editor, Commenter, Viewer, plus the
 * app's own Sender and Agent (the mockup does not draw those two).
 * Owner and Admin both manage members (CAPS.manage_members). Owner rows are locked for role changes and
 * for removal here; ownership moves only through "Transfer ownership" (owner only, in the ⋯ menu), which
 * makes the caller an Admin so a workspace never loses its last owner.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useT, type Key } from "@/lib/i18n";
import { workspaceApi, type Member } from "@/lib/api";
import { ApiError } from "@/lib/client-fetch";
import { avatarColor, avatarInitials } from "@/lib/avatar-color";
import { CAPS, can, lostCapabilities, roleChangeBlock, type Capability } from "@/lib/permissions";
import { inviteStatus, ROLE_ORDER, type InviteRole, type MemberRole } from "@/lib/workspace";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorState } from "@/components/StatusUI";
import { IconSearch } from "@/components/shell/icons";
import { SettingsLayout } from "@/components/settings/SettingsLayout";
import { useWorkspace } from "@/components/settings/useWorkspace";
import { FilterDropdown } from "./FilterDropdown";
import { InviteDrawer } from "./InviteDrawer";
import { MemberOverflowMenu, type OverflowAction } from "./MemberOverflowMenu";
import { RoleDropdown } from "./RoleDropdown";

const CAP_ROWS: { cap: Capability; label: Key }[] = [
  { cap: "view", label: "memCapView" },
  { cap: "edit", label: "memCapEdit" },
  { cap: "comment", label: "memCapComment" },
  { cap: "send", label: "memCapSend" },
  { cap: "manage_members", label: "memCapManage" },
  { cap: "manage_settings", label: "memCapSettings" },
  { cap: "transfer_ownership", label: "memCapTransfer" },
];

type RoleFilter = "all" | MemberRole;
type StatusFilter = "all" | "active" | "pending" | "expired";
type Confirm = { title: string; body: string; label: string; run: () => void };
type Toast = { kind: "ok" | "err"; text: string };

const keyOf = (email: string) => email.toLowerCase();

function displayName(email: string): string {
  const local = email.split("@")[0] ?? email;
  const name = local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p[0]!.toUpperCase() + p.slice(1))
    .join(" ");
  return name || email;
}

function daysLeft(iso: string | null): number {
  if (!iso) return 0;
  return Math.max(1, Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000));
}

function Avatar({ email }: { email: string }) {
  return (
    <span className="av" style={{ background: avatarColor(email) }} aria-hidden="true">
      {avatarInitials(email)}
    </span>
  );
}

export function MembersPage({ workspaceId }: { workspaceId: string }) {
  const { t, lang } = useT();
  const { ws, error, reload, retry, update } = useWorkspace(workspaceId);
  const [meEmail, setMeEmail] = useState<string | null | undefined>(undefined);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    workspaceApi
      .me()
      .then((m) => live && setMeEmail(m?.email ?? null))
      .catch(() => live && setMeEmail(null));
    return () => {
      live = false;
      clearTimeout(toastTimer.current);
    };
  }, []);

  const show = useCallback((kind: Toast["kind"], text: string) => {
    clearTimeout(toastTimer.current);
    setToast({ kind, text });
    toastTimer.current = setTimeout(() => setToast(null), 5500);
  }, []);

  const myRole = ws?.my_role;
  const manage = myRole ? can(myRole, "manage_members") : false;
  const canTransfer = myRole ? can(myRole, "transfer_ownership") : false;
  const meKey = meEmail ? keyOf(meEmail) : "";
  const roleName = (r: MemberRole) => t(`role_${r}` as const);
  const roleDropdownRefs = useRef<Map<string, HTMLElement | null>>(new Map());
  const fmtDate = (iso: string) =>
    new Intl.DateTimeFormat(lang === "th" ? "th-TH" : "en-GB", { dateStyle: "medium" }).format(new Date(iso));

  // ---- derived rows -------------------------------------------------------------------------
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (ws?.members ?? [])
      .map((m) => ({ m, key: keyOf(m.email), status: inviteStatus(m), name: displayName(m.email) }))
      .filter((r) => {
        if (needle && !r.name.toLowerCase().includes(needle) && !r.key.includes(needle)) return false;
        if (roleFilter !== "all" && r.m.role !== roleFilter) return false;
        const s: StatusFilter = r.status === "joined" ? "active" : r.status;
        return statusFilter === "all" || s === statusFilter;
      });
  }, [ws, q, roleFilter, statusFilter]);

  const joined = rows
    .filter((r) => r.status === "joined")
    .sort((a, b) => Number(b.m.role === "owner") - Number(a.m.role === "owner") || a.key.localeCompare(b.key));
  const invites = rows.filter((r) => r.status !== "joined").sort((a, b) => a.key.localeCompare(b.key));
  const totalJoined = (ws?.members ?? []).filter((m) => m.joined_at).length;
  const totalInvites = (ws?.members ?? []).length - totalJoined;

  const isOwnerRow = (m: Member) => !!myRole && !!roleChangeBlock(myRole, m.role, keyOf(m.email) === meKey);
  const selectable = joined.filter((r) => manage && !isOwnerRow(r.m));
  const picked = selectable.filter((r) => selected.has(r.key));
  const allPicked = selectable.length > 0 && picked.length === selectable.length;

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = picked.length > 0 && !allPicked;
  }, [picked.length, allPicked]);

  const toggleRow = (key: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  const toggleAll = () =>
    setSelected((s) => {
      const n = new Set(s);
      for (const r of selectable) {
        if (allPicked) n.delete(r.key);
        else n.add(r.key);
      }
      return n;
    });

  // ---- actions ------------------------------------------------------------------------------
  async function applyRole(targets: Member[], role: InviteRole) {
    const prev = new Map(targets.map((m) => [keyOf(m.email), m.role] as const));
    // Optimistic: show the new role now, put the old one back for anything the server refuses.
    update((w) => ({ ...w, members: w.members.map((m) => (prev.has(keyOf(m.email)) ? { ...m, role } : m)) }));
    const res = await Promise.allSettled(targets.map((m) => workspaceApi.setRole(workspaceId, m.email, role)));
    const failed = targets.filter((_, i) => {
      const r = res[i]!;
      return r.status !== "fulfilled" || r.value !== true;
    });
    if (failed.length) {
      const bad = new Set(failed.map((m) => keyOf(m.email)));
      update((w) => ({
        ...w,
        members: w.members.map((m) => (bad.has(keyOf(m.email)) ? { ...m, role: prev.get(keyOf(m.email))! } : m)),
      }));
      show("err", failed.length === 1 ? t("memRoleFailed", { email: failed[0]!.email }) : t("memRolesFailed", { n: failed.length }));
    } else {
      show("ok", targets.length === 1 ? t("roleSaved", { email: targets[0]!.email }) : t("memRolesSaved", { n: targets.length }));
    }
    setSelected(new Set());
    void reload();
  }

  function requestRole(emails: string[], role: InviteRole) {
    const keys = new Set(emails.map(keyOf));
    // Owners are never changed here, so a workspace always keeps its owner.
    const targets = (ws?.members ?? []).filter((m) => m.joined_at && keys.has(keyOf(m.email)) && m.role !== "owner" && m.role !== role);
    if (!targets.length) return;
    const lost = [...new Set(targets.flatMap((m) => lostCapabilities(m.role, role)))].map((c) => t(`cap_${c}` as const)).join(", ");
    if (!lost) return void applyRole(targets, role);
    setConfirm({
      title: targets.length === 1 ? t("confirmTitle", { email: targets[0]!.email }) : t("memBulkConfirmTitle", { n: targets.length }),
      body:
        targets.length === 1
          ? t("confirmBody", { role: roleName(role), lost })
          : t("memBulkConfirmBody", { role: roleName(role), lost }),
      label: t("confirmYes"),
      run: () => void applyRole(targets, role),
    });
  }

  async function doRemove(emails: string[]) {
    const res = await Promise.allSettled(emails.map((e) => workspaceApi.removeMember(workspaceId, e)));
    const gone = new Set<string>();
    let lastOwner = false;
    res.forEach((r, i) => {
      if (r.status === "fulfilled") gone.add(keyOf(emails[i]!));
      else if (r.reason instanceof ApiError && r.reason.code === "LAST_OWNER") lastOwner = true;
    });
    if (gone.size) update((w) => ({ ...w, members: w.members.filter((m) => !gone.has(keyOf(m.email))) }));
    const failed = emails.length - gone.size;
    if (!failed) show("ok", emails.length === 1 ? t("memRemoved", { email: emails[0]! }) : t("memRemovedMany", { n: emails.length }));
    else if (lastOwner) show("err", t("memLastOwner"));
    else show("err", emails.length === 1 ? t("memRemoveFailed", { email: emails[0]! }) : t("memRemoveManyFailed", { n: failed }));
    setSelected(new Set());
    void reload();
  }

  function requestRemove(emails: string[]) {
    const keys = new Set(emails.map(keyOf));
    // Never remove an owner from here: that is how a workspace would lose its last one.
    const targets = (ws?.members ?? []).filter((m) => m.joined_at && keys.has(keyOf(m.email)) && m.role !== "owner").map((m) => m.email);
    if (!targets.length) return;
    setConfirm({
      title: targets.length === 1 ? t("memRemoveTitle", { email: targets[0]! }) : t("memRemoveManyTitle", { n: targets.length }),
      body: targets.length === 1 ? t("memRemoveBody") : t("memRemoveManyBody"),
      label: t("memRemoveConfirm"),
      run: () => void doRemove(targets),
    });
  }

  function requestTransfer(email: string) {
    if (!canTransfer || keyOf(email) === meKey) return;
    setConfirm({
      title: t("memTransferTitle", { email }),
      body: t("memTransferBody", { email }),
      label: t("memTransferConfirm"),
      run: () => void doTransfer(email),
    });
  }

  async function doTransfer(email: string) {
    try {
      await workspaceApi.transferOwnership(workspaceId, email);
      show("ok", t("memTransferred", { email }));
      void reload();
    } catch {
      show("err", t("memTransferFailed"));
    }
  }

  async function copyEmail(email: string) {
    try {
      await navigator.clipboard.writeText(email);
      show("ok", t("memCopied"));
    } catch {
      show("err", t("memLinkCopyFailed"));
    }
  }

  function onOverflow(email: string, action: OverflowAction, opts?: { pending?: boolean }) {
    switch (action) {
      case "change_role": {
        const wrap = roleDropdownRefs.current.get(keyOf(email));
        wrap?.querySelector<HTMLButtonElement>("button.role-btn")?.click();
        break;
      }
      case "resend":
        void inviteAction(email, "resend");
        break;
      case "copy_email":
        void copyEmail(email);
        break;
      case "transfer":
        requestTransfer(email);
        break;
      case "remove":
        if (opts?.pending) void inviteAction(email, "revoke");
        else requestRemove([email]);
        break;
      default:
        break;
    }
  }

  async function inviteAction(email: string, kind: "resend" | "revoke") {
    const k = keyOf(email);
    setBusy((s) => new Set(s).add(k));
    try {
      if (kind === "resend") {
        await workspaceApi.resendInvite(workspaceId, email);
        show("ok", t("memResent", { email }));
      } else {
        await workspaceApi.revokeInvite(workspaceId, email);
        update((w) => ({ ...w, members: w.members.filter((m) => !(keyOf(m.email) === k && !m.joined_at)) }));
        show("ok", t("memRevoked", { email }));
      }
      void reload();
    } catch {
      show("err", t("memActionFailed"));
    } finally {
      setBusy((s) => {
        const n = new Set(s);
        n.delete(k);
        return n;
      });
    }
  }

  // ---- render -------------------------------------------------------------------------------
  const body = (() => {
    if (error && ws === undefined) return <ErrorState onRetry={retry} />;
    if (ws === null) return <ErrorState title={t("errorTitle")} body={t("joinInvalid")} />;
    if (ws === undefined || meEmail === undefined) {
      return (
        <div aria-busy="true" aria-live="polite">
          <p className="sr-only">{t("loadingWorkspace")}</p>
          <div className="skel skel-block" style={{ width: "30%", height: 28 }} />
          <div className="skel skel-block" style={{ width: "55%" }} />
          <div className="skel skel-card" style={{ marginTop: 16 }} />
        </div>
      );
    }

    const filtersOn = q.trim() !== "" || roleFilter !== "all" || statusFilter !== "all";
    const clearFilters = () => {
      setQ("");
      setRoleFilter("all");
      setStatusFilter("all");
    };

    return (
      <>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
          <div>
            <h1>{t("memTitle", { n: totalJoined })}</h1>
            <p className="lead">{t("memLead", { name: ws.name })}</p>
          </div>
          {manage && (
            <button type="button" className="btn btn-primary" aria-haspopup="dialog" onClick={() => setDrawer(true)}>
              {t("invite")}
            </button>
          )}
        </div>

        <div className="members-toolbar">
          <div className="search-box" role="search">
            <IconSearch size={16} />
            <input
              type="text"
              value={q}
              autoComplete="off"
              aria-label={t("memSearch")}
              placeholder={t("memSearch")}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <FilterDropdown<RoleFilter>
            label={t("memFilterRole")}
            value={roleFilter}
            onChange={setRoleFilter}
            options={[{ value: "all", label: t("memAllRoles") }, ...ROLE_ORDER.map((r) => ({ value: r, label: roleName(r) }))]}
          />
          <FilterDropdown<StatusFilter>
            label={t("memFilterStatus")}
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "all", label: t("memAllStatuses") },
              { value: "active", label: t("memStatusActive") },
              { value: "pending", label: t("status_pending") },
              { value: "expired", label: t("status_expired") },
            ]}
          />
        </div>

        <div className="panel members-panel">
          <div className="members-table-scroll">
            <table className="members-table">
              <thead>
                <tr>
                  {manage && (
                    <th scope="col" style={{ width: 36 }}>
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        aria-label={t("memSelectAll")}
                        checked={allPicked}
                        disabled={selectable.length === 0}
                        onChange={toggleAll}
                      />
                    </th>
                  )}
                  <th scope="col">{t("memColPerson")}</th>
                  <th scope="col">{t("colRole")}</th>
                  <th scope="col">{t("colJoined")}</th>
                  <th scope="col">{t("colStatus")}</th>
                  <th scope="col"><span className="sr-only">{t("actions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {joined.length === 0 && (
                  <tr>
                    <td colSpan={manage ? 6 : 5} data-label="">
                      <span className="muted">{t("memNoMatches")}</span>{" "}
                      {filtersOn && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                          {t("memClearFilters")}
                        </button>
                      )}
                    </td>
                  </tr>
                )}
                {joined.map((r) => {
                  const { m } = r;
                  const self = r.key === meKey;
                  const locked = manage && isOwnerRow(m);
                  const name = self ? t("memYouTag") : r.name;
                  return (
                    <tr key={r.key} className={locked ? "is-owner" : undefined}>
                      {manage && (
                        <td data-label="">
                          <input
                            type="checkbox"
                            aria-label={t("memSelectRow", { name })}
                            checked={selected.has(r.key)}
                            disabled={locked}
                            onChange={() => toggleRow(r.key)}
                          />
                        </td>
                      )}
                      <td data-label={t("memColPerson")}>
                        <div className="who">
                          <Avatar email={m.email} />
                          <div>
                            <strong>{name}</strong>
                            <span>{m.email}</span>
                          </div>
                        </div>
                      </td>
                      <td data-label={t("colRole")}>
                        <span
                          ref={(el) => {
                            roleDropdownRefs.current.set(r.key, el);
                          }}
                        >
                          {!manage ? (
                            <RoleDropdown readOnly value={m.role} onSelect={() => {}} />
                          ) : locked ? (
                            <RoleDropdown
                              value={m.role}
                              lockedReason={self ? t("memOwnerLockedSelf") : t("memOwnerLocked")}
                              onSelect={() => {}}
                            />
                          ) : (
                            <RoleDropdown
                              value={m.role}
                              email={m.email}
                              onSelect={(role) => requestRole([m.email], role)}
                              onRemove={() => requestRemove([m.email])}
                            />
                          )}
                        </span>
                      </td>
                      <td data-label={t("colJoined")}>{m.joined_at ? fmtDate(m.joined_at) : t("notJoined")}</td>
                      <td data-label={t("colStatus")}>
                        <span className="status-chip status-active">
                          <span className="dot-s" aria-hidden="true" />
                          {t("memStatusActive")}
                        </span>
                      </td>
                      <td data-label="" className="row-actions">
                        {myRole && (
                          <MemberOverflowMenu
                            email={m.email}
                            myRole={myRole}
                            targetRole={m.role}
                            disabled={locked && m.role === "owner"}
                            onAction={(a) => onOverflow(m.email, a)}
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {manage && picked.length > 0 && (
            <div className="bulk-bar" role="region" aria-label={t("memBulkActions")}>
              <span>{t("memSelected", { n: picked.length })}</span>
              <RoleDropdown variant="bulk" onSelect={(role) => requestRole(picked.map((r) => r.m.email), role)} />
              <button type="button" className="btn btn-danger btn-sm" onClick={() => requestRemove(picked.map((r) => r.m.email))}>
                {t("memRemove")}
              </button>
              <span className="spacer" />
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelected(new Set())}>
                {t("memClear")}
              </button>
            </div>
          )}
        </div>

        {invites.length > 0 && (
          <section className="pending-block" aria-labelledby="mem-pending-h">
            <h2 id="mem-pending-h">{t("memPendingTitle", { n: totalInvites })}</h2>
            <div className="panel" style={{ overflow: "auto" }}>
              <table className="members-table">
                <thead>
                  <tr>
                    <th scope="col">{t("colEmail")}</th>
                    <th scope="col">{t("colRole")}</th>
                    <th scope="col">{t("memColExpires")}</th>
                    {manage && <th scope="col">{t("actions")}</th>}
                  </tr>
                </thead>
                <tbody>
                  {invites.map((r) => {
                    const expired = r.status === "expired";
                    const days = daysLeft(r.m.invite_expires_at);
                    const working = busy.has(r.key);
                    return (
                      <tr key={r.key}>
                        <td data-label={t("colEmail")}>
                          <div className="who">
                            <Avatar email={r.m.email} />
                            <div>
                              <strong>{r.m.email}</strong>
                            </div>
                          </div>
                        </td>
                        <td data-label={t("colRole")}>{roleName(r.m.role)}</td>
                        <td data-label={t("memColExpires")}>
                          <span className={expired ? "status-chip status-suspended" : "status-chip status-invited"}>
                            <span className="dot-s" aria-hidden="true" />
                            {expired ? t("status_expired") : days === 1 ? t("memInvitedDay") : t("memInvitedDays", { n: days })}
                          </span>
                        </td>
                        {manage && myRole && (
                          <td data-label={t("actions")}>
                            <div className="invite-actions">
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                disabled={working}
                                aria-label={t("memResendFor", { email: r.m.email })}
                                onClick={() => void inviteAction(r.m.email, "resend")}
                              >
                                {t("memResend")}
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                disabled={working}
                                aria-label={t("memRevokeFor", { email: r.m.email })}
                                onClick={() => void inviteAction(r.m.email, "revoke")}
                              >
                                {t("memRevoke")}
                              </button>
                              <MemberOverflowMenu
                                email={r.m.email}
                                myRole={myRole}
                                targetRole={r.m.role}
                                pending
                                onAction={(a) => onOverflow(r.m.email, a, { pending: true })}
                              />
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <details className="role-help">
          <summary className="role-help-trigger">{t("memHelpTrigger")}</summary>
          <div className="matrix">
            <table>
              <thead>
                <tr>
                  <th scope="col">{t("memMatrixPermission")}</th>
                  {ROLE_ORDER.map((r) => (
                    <th key={r} scope="col">
                      {roleName(r)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {CAP_ROWS.map(({ cap, label }) => (
                  <tr key={cap}>
                    <th scope="row">{t(label)}</th>
                    {ROLE_ORDER.map((r) => {
                      const yes = CAPS[r].includes(cap);
                      return (
                        <td key={r} className={yes ? "yes" : "no"}>
                          <span aria-hidden="true">{yes ? "✓" : "—"}</span>
                          <span className="sr-only">{yes ? t("memYes") : t("memNo")}</span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>

        {manage && (
          <InviteDrawer
            open={drawer}
            workspaceId={ws.id}
            workspaceName={ws.name}
            memberEmails={ws.members.filter((m) => m.joined_at).map((m) => m.email)}
            onClose={() => setDrawer(false)}
            onSent={({ sent, skipped }) => {
              setDrawer(false);
              show("ok", t("inviteSent", { n: sent }) + (skipped.length ? ` ${t("memInviteSkipped", { list: skipped.join(", ") })}` : ""));
              void reload();
            }}
          />
        )}
      </>
    );
  })();

  return (
    <SettingsLayout workspaceId={workspaceId} active="members" workspaceName={ws?.name} role={ws?.my_role}>
      {body}
      <div className="sr-only" role="status" aria-live="polite">
        {picked.length > 0 ? t("memSelected", { n: picked.length }) : ""}
      </div>
      <div className="sr-only" role="status" aria-live="polite">
        {toast?.text ?? ""}
      </div>
      {toast && (
        <div className={`toast ${toast.kind}${picked.length > 0 ? " with-bulk" : ""}`} aria-hidden="true">
          {toast.text}
        </div>
      )}
      <ConfirmDialog
        open={!!confirm}
        title={confirm?.title ?? ""}
        body={confirm?.body ?? ""}
        confirmLabel={confirm?.label ?? ""}
        onConfirm={() => {
          const c = confirm;
          setConfirm(null);
          c?.run();
        }}
        onCancel={() => setConfirm(null)}
      />
    </SettingsLayout>
  );
}
