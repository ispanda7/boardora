"use client";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { useT, type Key } from "@/lib/i18n";
import { ApiError } from "@/lib/client-fetch";
import { CAPS } from "@/lib/permissions";
import { avatarColor, avatarInitials } from "@/lib/avatar-color";
import type { AttentionItem } from "@/lib/home-derive";
import { bangkokParts, dayKeyBangkok, groupByDay } from "@/lib/relative-time";
import {
  fetchHome,
  homeToShellData,
  invalidateHome,
  toggleStar,
  type HomeRecent,
  type WorkspaceHome,
} from "@/lib/shell-data";
import { InviteDialog } from "./InviteDialog";
import { PageError } from "./PageError";
import { formatRelative, RelativeTime } from "./RelativeTime";
import { RoleChip } from "./RoleChip";
import { AppShell } from "./shell/AppShell";
import { IconDocs, IconMembers, IconPackage } from "./shell/icons";

type Load = "loading" | "ok" | "error" | "notfound";
type T = ReturnType<typeof useT>["t"];

const MAX_TEAM_AVATARS = 5;

function greetingKey(now: Date): Key {
  const h = bangkokParts(now).hh;
  if (h >= 5 && h < 12) return "wsGreetMorning";
  if (h >= 12 && h < 17) return "wsGreetAfternoon";
  return "wsGreetEvening";
}

function dateLabel(day: string, lang: string): string {
  return new Intl.DateTimeFormat(lang === "th" ? "th-TH-u-ca-gregory" : "en-GB", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${day}T12:00:00+07:00`));
}

function dayHeading(day: string, now: Date, t: T, lang: string): string {
  if (day === dayKeyBangkok(now)) return `${t("wsToday")} · ${dateLabel(day, lang)}`;
  if (day === dayKeyBangkok(new Date(now.getTime() - 86_400_000))) return t("wsYesterday");
  return dateLabel(day, lang);
}

function clock(iso: string): string {
  const p = bangkokParts(iso);
  return `${String(p.hh).padStart(2, "0")}:${String(p.mm).padStart(2, "0")}`;
}

/* ———————————————————————————— Loading ———————————————————————————— */

function HomeSkeleton() {
  const { t } = useT();
  const block = (h: number, extra?: CSSProperties) => <div className="skel" style={{ height: h, borderRadius: 12, ...extra }} />;
  return (
    <div role="status" aria-busy="true">
      <h1 className="sr-only">{t("loadingWorkspace")}</h1>
      <span className="sr-only">{t("loadingWorkspace")}</span>
      <div aria-hidden="true">
        <div className="skel skel-block" style={{ width: "36%", height: 28 }} />
        <div className="skel skel-block" style={{ width: "55%", height: 14, marginBottom: 20 }} />
        {block(96, { marginBottom: 20 })}
        <div className="home-grid">
          <div className="home-col">
            {block(200)}
            <div className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
              {block(140, { flex: 1 })}
              {block(140, { flex: 1 })}
            </div>
          </div>
          <div className="home-col">
            {block(240)}
            {block(120)}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ———————————————————————————— Package + pipeline ———————————————————————————— */

function PackageStrip({ home, now }: { home: WorkspaceHome; now: Date }) {
  const { t } = useT();
  const pkg = home.pipeline.package;
  const stepLabel: Record<string, Key> = {
    idea: "wsStepIdea",
    doc: "wsStepDoc",
    package: "wsStepPackage",
    sent: "wsStepSent",
    result: "wsStepResult",
  };
  const stateLabel: Record<string, Key> = { done: "wsStatusDone", now: "wsStatusNow", todo: "wsStatusTodo" };
  const result = pkg
    ? ({
        none: ["chip chip-muted", "wsPkgResultNone"],
        pending: ["chip chip-warn", "wsPkgResultPending"],
        succeeded: ["chip chip-ok", "wsPkgResultSucceeded"],
        failed: ["chip chip-danger", "wsPkgResultFailed"],
      } as const)[pkg.resultStatus]
    : null;
  const pkgHref = pkg ? `/workspaces/${home.workspace.id}/packages/${pkg.id}` : null;

  return (
    <section className="pkg-strip" aria-label={t("wsPkgStatus")}>
      <div>
        <p className="title">{pkg ? pkg.label : t("wsPkgNone")}</p>
        {pkg && result && pkgHref ? (
          <>
            <div className="row">
              <span className="chip chip-frozen">{t("toolFrozen")}</span>
              <span className={result[0]}>{t(result[1])}</span>
              <Link className="tiny" href={pkgHref} style={{ color: "var(--sn-primary-text)", fontWeight: 600 }}>
                {t("wsPkgOpen")}
              </Link>
            </div>
            <div className="facts">
              <span>
                {t("packageHash")} {pkg.hashShort}
              </span>
              <span>{t("wsPkgItems", { n: pkg.itemCount })}</span>
              {pkg.sentAt && <span>{t("wsPkgSent", { when: formatRelative(t, pkg.sentAt, now) })}</span>}
            </div>
          </>
        ) : (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {t("wsPkgNoneHint")}
          </p>
        )}
      </div>
      <div>
        <p className="title">{t("wsPipeline")}</p>
        <div className="pipeline" role="list" aria-label={t("wsPipelineAria")}>
          {home.pipeline.steps.map((s, i) => (
            <Fragment key={s.id}>
              <span className={`step ${s.state}`} role="listitem">
                <span className="n" aria-hidden="true">
                  {i + 1}
                </span>
                {t(stepLabel[s.id] ?? "wsStepIdea")}
                <span className="sr-only"> ({t(stateLabel[s.state] ?? "wsStatusTodo")})</span>
              </span>
              {i < home.pipeline.steps.length - 1 && (
                <span className="arrow" aria-hidden="true">
                  →
                </span>
              )}
            </Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ———————————————————————————— Attention ———————————————————————————— */

function expiresInDays(iso: string, now: Date): number {
  return Math.max(1, Math.ceil((Date.parse(iso) - now.getTime()) / 86_400_000));
}

function AttentionRow({ a, now }: { a: AttentionItem; now: Date }) {
  const { t } = useT();
  const when = formatRelative(t, a.at, now);
  let title = a.title;
  let meta = a.body;
  let action = t("open");
  let tone = "";
  let primary = false;
  let Icon = IconDocs;
  if (a.kind === "package_confirm") {
    title = t("wsAttnPackage", { name: a.title });
    meta = `${t("wsAttnPackageMeta")} · ${when}`;
    action = t("wsReviewShort");
    tone = "warn";
    primary = true;
    Icon = IconPackage;
  } else if (a.kind === "doc_comment") {
    title = t("wsAttnComment", { doc: a.title });
    meta = `“${a.body}” · ${when}`;
    action = t("wsAttnReply");
  } else if (a.kind === "pending_invite") {
    title = t("wsAttnInvite", { email: a.title });
    meta = t("wsAttnExpires", { n: expiresInDays(a.at, now) });
    action = t("wsAttnManage");
    tone = "ok";
    Icon = IconMembers;
  }
  return (
    <article className="attn-item">
      <div className={`ico-wrap ${tone}`.trim()} aria-hidden="true">
        <Icon />
      </div>
      <div>
        <strong>{title}</strong>
        <div className="meta">{meta}</div>
      </div>
      <Link className={primary ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm"} href={a.href}>
        {action}
      </Link>
    </article>
  );
}

function AttentionPanel({ items, now }: { items: AttentionItem[]; now: Date }) {
  const { t } = useT();
  return (
    <section className="panel" aria-labelledby="attn-h">
      <div className="panel-head">
        <h2 id="attn-h">
          {t("wsAttentionTitle")}
          {items.length > 0 && <span className="muted"> · {items.length}</span>}
        </h2>
      </div>
      {items.length === 0 ? (
        <div className="attn-empty" role="status">
          <strong>{t("wsCaughtUp")}</strong>
          {t("wsNotificationsEmpty")}
        </div>
      ) : (
        <div className="attn-list">
          {items.map((a) => (
            <AttentionRow key={a.id} a={a} now={now} />
          ))}
        </div>
      )}
    </section>
  );
}

/* ———————————————————————————— Recent boards & docs ———————————————————————————— */

function RecentCard({ r, onStar, now }: { r: HomeRecent; onStar: (r: HomeRecent) => void; now: Date }) {
  const { t } = useT();
  const typeLabel = r.type === "board" ? t("wsTypeBoard") : t("wsTypeDoc");
  return (
    <div className="item-card stretch">
      {r.type === "board" && r.thumbnail_svg ? (
        // Server-built SVG from board geometry; colours are escaped in boardThumbnailSvg.
        <div className="thumb" aria-hidden="true" dangerouslySetInnerHTML={{ __html: r.thumbnail_svg }} />
      ) : (
        <div className="thumb" aria-hidden="true">
          {r.snippet.length > 0 ? (
            <div className="doc-snippet">
              {r.snippet.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          ) : (
            <div className="doc-lines">
              <i />
              <i />
              <i />
              <i />
            </div>
          )}
        </div>
      )}
      <div className="body">
        <div className="top">
          <span aria-hidden="true">{r.type === "board" ? "▦" : "¶"}</span>
          <Link className="card-link" href={r.href}>
            <span className="sr-only">{typeLabel}: </span>
            <strong>{r.title}</strong>
          </Link>
          <button
            type="button"
            className={r.starred ? "star-btn on" : "star-btn"}
            aria-pressed={r.starred}
            aria-label={t("wsStarItem", { title: r.title })}
            onClick={() => onStar(r)}
          >
            <span aria-hidden="true">{r.starred ? "★" : "☆"}</span>
          </button>
        </div>
        <div className="meta">
          <span>{t("wsEdited", { when: formatRelative(t, r.updated_at, now) })}</span>
          {r.linked_requirements > 0 && (
            <span className="link-badge">
              {r.linked_requirements === 1 ? t("wsLinkedOne") : t("wsLinkedMany", { n: r.linked_requirements })}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function RecentPanel({
  workspaceId,
  items,
  onStar,
  starError,
  now,
}: {
  workspaceId: string;
  items: HomeRecent[];
  onStar: (r: HomeRecent) => void;
  starError: boolean;
  now: Date;
}) {
  const { t } = useT();
  return (
    <section className="panel" aria-labelledby="recent-h">
      <div className="panel-head">
        <h2 id="recent-h">{t("wsRecentBoardsDocs")}</h2>
        <Link className="tiny" href={`/workspaces/${workspaceId}/boards`} style={{ color: "var(--sn-primary-text)", fontWeight: 600 }}>
          {t("wsBrowse")}
        </Link>
      </div>
      {starError && (
        <p className="field-err" role="alert" style={{ margin: 0, padding: "8px 16px 0" }}>
          {t("wsStarFailed")}
        </p>
      )}
      {items.length === 0 ? (
        <div className="attn-empty">{t("wsRecentEmpty")}</div>
      ) : (
        <div className="card-grid">
          {items.map((r) => (
            <RecentCard key={`${r.type}:${r.id}`} r={r} onStar={onStar} now={now} />
          ))}
        </div>
      )}
    </section>
  );
}

/* ———————————————————————————— Team ———————————————————————————— */

function TeamPanel({
  home,
  onInvite,
}: {
  home: WorkspaceHome;
  onInvite: () => void;
}) {
  const { t } = useT();
  const team = home.team;
  const shown = team.slice(0, MAX_TEAM_AVATARS);
  const extra = team.length - shown.length;
  return (
    <section className="panel" aria-labelledby="team-h">
      <div className="panel-head">
        <h2 id="team-h">{t("wsTeamTitle")}</h2>
        <Link
          className="tiny"
          href={`/workspaces/${home.workspace.id}/settings/members`}
          style={{ color: "var(--sn-primary-text)", fontWeight: 600 }}
        >
          {t("wsMembersLink", { n: team.length })}
        </Link>
      </div>
      <div className="team-strip">
        <div className="av-stack" role="list" aria-label={t("members")}>
          {shown.map((m) => (
            <span
              key={m.user_id}
              role="listitem"
              className="av"
              style={{ background: avatarColor(m.email) }}
              title={`${m.email} · ${t(`role_${m.role}` as Key)}`}
            >
              <span aria-hidden="true">{avatarInitials(m.email)}</span>
              <span className="sr-only">{m.email}</span>
            </span>
          ))}
          {extra > 0 && (
            <span role="listitem" className="av" style={{ background: "var(--av-5)" }} title={t("wsMoreMembers", { n: extra })}>
              <span aria-hidden="true">+{extra}</span>
              <span className="sr-only">{t("wsMoreMembers", { n: extra })}</span>
            </span>
          )}
        </div>
        {home.can.manage_members && (
          <button type="button" className="invite-tile" style={{ cursor: "pointer", padding: 0 }} aria-label={t("invite")} onClick={onInvite}>
            ＋
          </button>
        )}
      </div>
    </section>
  );
}

/* ———————————————————————————— Activity ———————————————————————————— */

const ACTIVITY: Record<string, { glyph: string; label: Key }> = {
  board_updated: { glyph: "▦", label: "wsActBoard" },
  doc_updated: { glyph: "¶", label: "wsActDoc" },
  comment: { glyph: "“", label: "wsActComment" },
  package: { glyph: "⇪", label: "wsActPackage" },
  joined: { glyph: "+", label: "wsActJoined" },
};

function activitySentence(
  t: (k: Key, vars?: Record<string, string | number>) => string,
  ev: WorkspaceHome["activity"][number],
): string {
  const roleLabel = ev.role ? (ev.role in CAPS ? t(`role_${ev.role}` as Key) : ev.role) : "";
  if (ev.kind === "comment") {
    return ev.self
      ? t("wsActSentence_comment_you", { target: ev.title })
      : t("wsActSentence_comment", { actor: ev.actor || t("wsActSomeone"), target: ev.title });
  }
  if (ev.kind === "joined") {
    return ev.self
      ? t("wsActSentence_joined_you", { role: roleLabel })
      : t("wsActSentence_joined", { actor: ev.actor || ev.title || t("wsActSomeone"), role: roleLabel });
  }
  if (ev.kind === "board_updated") return t("wsActSentence_board_updated", { target: ev.title });
  if (ev.kind === "doc_updated") return t("wsActSentence_doc_updated", { target: ev.title });
  if (ev.kind === "package") return t("wsActSentence_package", { target: ev.title });
  return ev.title;
}

function ActivityPanel({ events, now }: { events: WorkspaceHome["activity"]; now: Date }) {
  const { t, lang } = useT();
  const groups = groupByDay(events);
  return (
    <section className="panel" aria-labelledby="act-h">
      <div className="panel-head">
        <h2 id="act-h">{t("wsActivity")}</h2>
      </div>
      {groups.length === 0 ? (
        <div className="attn-empty">{t("wsActivityEmpty")}</div>
      ) : (
        <div className="activity">
          {groups.map((g) => (
            <div key={g.day}>
              <div className="day">{dayHeading(g.day, now, t, lang)}</div>
              {g.items.map((ev) => {
                const k = ACTIVITY[ev.kind];
                const sentence = activitySentence(t, ev);
                return (
                  <div className="ev" key={ev.id}>
                    <span className="av sm" style={{ background: avatarColor(ev.kind) }} aria-hidden="true">
                      {k?.glyph ?? "•"}
                    </span>
                    <div>
                      {ev.href ? (
                        <Link href={ev.href} style={{ color: "inherit" }}>
                          <strong>{sentence}</strong>
                        </Link>
                      ) : (
                        <strong>{sentence}</strong>
                      )}
                      <div className="t">
                        {k ? t(k.label) : ev.kind} · <time dateTime={ev.at}>{clock(ev.at)}</time>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ———————————————————————————— Getting started ———————————————————————————— */

const CHECK_LABEL: Record<string, Key> = {
  board: "wsCheckBoard",
  link: "wsCheckLink",
  review: "wsCheckReview",
  sent: "wsCheckSent",
};

function Checklist({ workspaceId, checklist }: { workspaceId: string; checklist: WorkspaceHome["checklist"] }) {
  const { t } = useT();
  const storeKey = `boardora.checklistDismissed.${workspaceId}`;
  const headId = useId();
  const bodyId = useId();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(storeKey) === "1";
    } catch {
      return false;
    }
  });
  const [open, setOpen] = useState(true);
  if (dismissed) return null;

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(storeKey, "1");
    } catch {
      /* storage unavailable: hidden for this visit only */
    }
  }

  const pct = checklist.total ? Math.round((checklist.done / checklist.total) * 100) : 0;
  return (
    <section className="panel" aria-labelledby={headId}>
      <div className={open ? "panel-head" : "panel-head flush"}>
        <h2 id={headId}>
          <button type="button" className="collapse-btn" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((v) => !v)}>
            <span className="chev" aria-hidden="true">
              ▾
            </span>
            {t("wsOnboardTitle")}
          </button>
        </h2>
        <div className="row">
          <span className="muted">
            {checklist.done}/{checklist.total}
          </span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={dismiss}>
            {t("wsDismiss")}
          </button>
        </div>
      </div>
      <div id={bodyId} hidden={!open}>
        <div className="progress-bar" style={{ marginTop: 12 }} aria-hidden="true">
          <i style={{ width: `${pct}%` }} />
        </div>
        <div className="checklist">
          {checklist.items.map((it) => (
            <div key={it.id} className={it.done ? "check-row done" : "check-row"}>
              <span className="box" aria-hidden="true">
                {it.done ? "✓" : ""}
              </span>
              <span>{CHECK_LABEL[it.id] ? t(CHECK_LABEL[it.id]!) : it.id}</span>
              <span className="sr-only">({it.done ? t("wsStatusDone") : t("wsStatusTodo")})</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ———————————————————————————— Page ———————————————————————————— */

export function WorkspaceDetail({ id }: { id: string }) {
  const { t } = useT();
  const [home, setHome] = useState<WorkspaceHome | null>(null);
  const [load, setLoad] = useState<Load>("loading");
  const [nonce, setNonce] = useState(0);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [starError, setStarError] = useState(false);
  const loaded = useRef(false);

  // One home request per visit. The shell shares it (see fetchHome), so the sidebar does not fetch again.
  useEffect(() => {
    const ctrl = new AbortController();
    fetchHome(id, ctrl.signal)
      .then((h) => {
        loaded.current = true;
        setHome(h);
        setLoad("ok");
      })
      .catch((e) => {
        // A failed background refresh (after sending invites) keeps the page that is already showing.
        if (ctrl.signal.aborted || loaded.current) return;
        setLoad(e instanceof ApiError && (e.status === 404 || e.status === 403) ? "notfound" : "error");
      });
    return () => ctrl.abort();
  }, [id, nonce]);

  const retry = useCallback(() => {
    setLoad("loading");
    setNonce((n) => n + 1);
  }, []);

  const patchStar = useCallback((r: HomeRecent, starred: boolean) => {
    const same = (type: string, objId: string) => type === r.type && objId === r.id;
    setHome((h) =>
      h
        ? {
            ...h,
            recent: h.recent.map((x) => (same(x.type, x.id) ? { ...x, starred } : x)),
            starred: starred
              ? [
                  ...h.starred.filter((s) => !same(s.object_type, s.object_id)),
                  { object_type: r.type, object_id: r.id, created_at: new Date().toISOString() },
                ]
              : h.starred.filter((s) => !same(s.object_type, s.object_id)),
          }
        : h,
    );
  }, []);

  const onStar = useCallback(
    async (r: HomeRecent) => {
      const next = !r.starred;
      setStarError(false);
      patchStar(r, next);
      try {
        await toggleStar(id, r.type, r.id, next);
      } catch {
        patchStar(r, !next);
        setStarError(true);
      }
    },
    [id, patchStar],
  );

  const shellProps = home
    ? { workspaceName: home.workspace.name, role: home.workspace.my_role, ...homeToShellData(home) }
    : {};
  const now = new Date();

  let body;
  if (load === "error" || load === "notfound") {
    body = <PageError body={load === "notfound" ? t("wsNoAccess") : undefined} onRetry={load === "error" ? retry : undefined} />;
  } else if (!home) {
    body = <HomeSkeleton />;
  } else {
    const { can } = home;
    const base = `/workspaces/${id}`;
    body = (
      <>
        <div className="home-greet">
          <div>
            <h1>{t(greetingKey(now), { name: home.greeting_name })}</h1>
            <p className="sub">
              <RoleChip role={home.workspace.my_role} /> · Asia/Bangkok
              {home.pipeline.package?.sentAt &&
                ` · ${t("wsLastPackageSent", { when: formatRelative(t, home.pipeline.package.sentAt, now) })}`}
            </p>
          </div>
          <div className="quick-actions" role="group" aria-label={t("actions")}>
            {can.edit && (
              <Link className="btn btn-ghost" href={`${base}/boards?new=1`}>
                {t("wsNewBoard")}
              </Link>
            )}
            {can.edit && (
              <Link className="btn btn-ghost" href={`${base}/docs?new=1`}>
                {t("wsNewDoc")}
              </Link>
            )}
            {can.send && (
              <Link className="btn btn-primary" href={`${base}/packages/new`}>
                {t("wsReview")}
              </Link>
            )}
            {can.manage_members && (
              <button type="button" className="btn btn-soft" onClick={() => setInviteOpen(true)}>
                {t("invite")}
              </button>
            )}
          </div>
        </div>
        {!can.edit && !can.send && (
          <p className="muted" style={{ margin: "-8px 0 16px", fontSize: 13 }}>
            {t("viewOnlyNote")}
          </p>
        )}
        <div role="status" aria-live="polite">
          {notice && <p className="notice">{notice}</p>}
        </div>

        <PackageStrip home={home} now={now} />

        <div className="home-grid">
          <div className="home-col">
            <AttentionPanel items={home.attention} now={now} />
            <RecentPanel workspaceId={id} items={home.recent} onStar={onStar} starError={starError} now={now} />
            <TeamPanel home={home} onInvite={() => setInviteOpen(true)} />
          </div>
          <div className="home-col">
            <ActivityPanel events={home.activity} now={now} />
            <Checklist workspaceId={id} checklist={home.checklist} />
          </div>
        </div>

        {can.manage_members && (
          <InviteDialog
            open={inviteOpen}
            workspaceId={id}
            workspaceName={home.workspace.name}
            onClose={() => setInviteOpen(false)}
            onSent={(n) => {
              setNotice(t("inviteSent", { n }));
              invalidateHome(id);
              setNonce((v) => v + 1);
            }}
          />
        )}
      </>
    );
  }

  return (
    <AppShell mode="workspace" workspaceId={id} {...shellProps}>
      {body}
    </AppShell>
  );
}
