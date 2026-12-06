"use client";
import { useT } from "@/lib/i18n";
import type { Member } from "@/lib/api";
import { INVITE_ROLES, inviteStatus, type InviteRole, type MemberRole } from "@/lib/workspace";
import { field } from "./ui";

const badge = {
  joined: "border-success text-success",
  pending: "border-line-strong text-muted",
  expired: "border-danger text-danger",
} as const;

type Props = {
  members: Member[];
  /** When set, owner-only role dropdowns are shown. Called with the new role; parent runs the confirm step. */
  onChangeRole?: (m: Member, role: InviteRole) => void;
};

function RoleCell({ m, onChangeRole }: { m: Member; onChangeRole?: Props["onChangeRole"] }) {
  const { t } = useT();
  if (!onChangeRole || m.role === "owner") return <>{t(`role_${m.role}` as const)}</>;
  return (
    <select
      aria-label={t("changeRole", { email: m.email })}
      value={m.role}
      onChange={(e) => onChangeRole(m, e.target.value as InviteRole)}
      className={`${field} w-auto`}
    >
      {INVITE_ROLES.map((r) => <option key={r} value={r}>{t(`role_${r}` as const)}</option>)}
    </select>
  );
}

export function MemberList({ members, onChangeRole }: Props) {
  const { t, lang } = useT();
  const fmt = (iso: string) => new Intl.DateTimeFormat(lang === "th" ? "th-TH" : "en-GB", { dateStyle: "medium" }).format(new Date(iso));
  if (!members.length) return <p className="text-muted">{t("empty")}</p>;
  return (
    <>
      <table className="hidden w-full text-left sm:table">
        <thead className="border-b border-line text-sm text-muted">
          <tr>
            <th scope="col" className="py-2 pr-3 font-medium">{t("colEmail")}</th>
            <th scope="col" className="py-2 pr-3 font-medium">{t("colRole")}</th>
            <th scope="col" className="py-2 pr-3 font-medium">{t("colJoined")}</th>
            <th scope="col" className="py-2 font-medium">{t("colStatus")}</th>
          </tr>
        </thead>
        <tbody>
          {members.map((m) => {
            const s = inviteStatus(m);
            return (
              <tr key={m.email} className="border-b border-line">
                <th scope="row" className="py-2 pr-3 font-normal break-all">{m.email}</th>
                <td className="py-2 pr-3"><RoleCell m={m} onChangeRole={onChangeRole} /></td>
                <td className="py-2 pr-3">{m.joined_at ? fmt(m.joined_at) : t("notJoined")}</td>
                <td className="py-2"><span className={`rounded-full border px-2 py-0.5 text-sm ${badge[s]}`}>{t(`status_${s}` as const)}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <ul className="space-y-3 sm:hidden">
        {members.map((m) => {
          const s = inviteStatus(m);
          return (
            <li key={m.email} className="rounded-lg border border-line bg-surface p-3">
              <p className="break-all font-medium">{m.email}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                <RoleCell m={m} onChangeRole={onChangeRole} />
                <span>· {m.joined_at ? fmt(m.joined_at) : t("notJoined")}</span>
              </div>
              <span className={`mt-2 inline-block rounded-full border px-2 py-0.5 text-sm ${badge[s]}`}>{t(`status_${s}` as const)}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export type { MemberRole };
