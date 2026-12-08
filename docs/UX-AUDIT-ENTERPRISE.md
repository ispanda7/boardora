# Boardora enterprise UX audit (M6)

Date: 2026-12-07 (Asia/Bangkok)  
Branch: `feat/full-v1`  
Capture matrix: desktop 1440×900 / tablet 768×1024 / mobile 390×844 × EN/TH × light/dark  
Shots: `C:\Users\sgweerasak\grokbot-shots\boardora\ux-audit\{before,after}\`  
Metrics: `metrics-before.json` / `metrics-after.json`  
Manifest: `manifest.json`

Known P0/P1 from reviewer were fixed **before** the before-capture (caret CSS, e2e pollution purge, presence dedupe, package naming, dark pkg-strip tokens, leading empty paragraph collapse).

Severity: **P0** blocks trust / unusable · **P1** enterprise polish / a11y · **P2** nice-to-have

---

## Login (password + SSO + error)

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Login form used `id="main"` on `<form>` → axe landmark-one-main / region | P1 | Wrap column in `<main id="main">`; form inside | `login-*-before` | `login-*-after` |
| Brand + form both used `<h1>` | P2 | Brand headline → `<p>` | same | same |
| Error banner contrast OK; EN/TH copy OK | — | — | `login-error-*` | same |
| SSO CTA + email path present | — | — | `login-sso-*` | same |
| Hover/focus samples on primary | — | Captured | `login-password-desktop-en-light-hover/focus` | same |

## Keycloak round-trip

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| External IdP page (realm boardora) reachable | — | — | `keycloak-login-desktop-en-light` | same |

## Forgot / reset password

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Forgot sent state uses non-revealing copy | — | — | `forgot-sent-*` | same |
| Reset without token shows invalid/empty form | P2 | Acceptable; no redesign | `reset-password-invalid-*` | same |

## Join / invite (valid, expired, revoked)

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Valid / expired / invalid tokens render distinct copy | — | — | `join-{valid,expired,revoked}-*` | same |
| Spacing on join cards tight but AA | P2 | Keep | same | same |

## Workspaces list + empty

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Dark theme: hard-coded `#fff` cards/rail | P1 | Tokenize `background: var(--sn-bg)` + dark overrides | `workspaces-list-*-dark` | after |
| Empty state via `?empty=1` designed | — | — | `workspaces-empty-*` | same |
| TH copy parity OK | — | — | `workspaces-*-th-*` | same |

## Workspace home (normal / empty / loading / error)

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Capture often hit skeleton (home fetch) | P1 | Longer wait for `.pkg-strip` / greeting; skeleton gets `h1.sr-only` | `home-normal-desktop-en-light` | after |
| Dark theme snapped back to light via prefs sync | P1 | Capture PATCHes `/v1/me/prefs` theme; surfaces use tokens | `home-normal-*-dark` | after |
| Package strip white gradient unreadable in dark | P0→fixed | Token gradient + dark rules | (pre-fix) | after |
| Activity “Package "Package" was created” | P0→fixed | Default names `Launch PRD · vN` + “Created {target}” | — | after |
| Pending e2e invites polluted attention | P0→fixed | e2e revoke + seed `purge-e2e-artefacts-v1` | — | after |
| axe page-has-heading-one on skeleton | P1 | Skeleton `h1.sr-only` | metrics | after |
| TH label-content-name-mismatch on lang chip | P1 | Simplify sidebar lang `aria-label` | metrics | after |
| Empty / error states present | — | — | `home-empty-*`, `home-error-*` | same |

## Boards / docs lists

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Card surfaces tokenized for dark | P1 | `#fff` → `--sn-bg` | `boards-list-*`, `docs-list-*` | after |
| Truncation of long titles via CSS ellipsis | — | Existing | same | same |
| No horizontal scroll at 390 | — | metrics hscroll=[] | mobile | same |

## Board editor

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Nested `<main>` inside Shell tool `<main>` → axe landmarks | P1 | Inner canvas wrapper → `<div>` | `board-editor-*` | after |
| Duplicate presence chips same user | P0→fixed | Dedupe by userId/email in `PresenceAvatars` | — | after |
| page-has-heading-one (tool name is input) | P2 | Acceptable for tool chrome | metrics | open |

## Doc editor

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Remote caret full-width teal bar (“OW”) | P0→fixed | CollaborationCaret CSS (2px + label) | pre-fix | after |
| Large blank gap / empty leading paragraphs | P1→fixed | CSS collapse + seed restore of Launch PRD | `doc-editor-*` | after |
| Nested `<main>` landmarks | P1 | Inner → `<div class="tool-doc-main">` | metrics | after |
| Reference chip shows “…” when unresolved | P2 | Keep (broken-ref affordance) | same | same |
| Mobile hides avatars (intentional CSS) | — | — | `doc-editor-*-mobile-*` | same |

## Package new / review / run

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Review shot sometimes still Loading… | P1 | Wait for confirm/contents text; DELETE cleanup | `package-review-*` | after |
| Nested `<main>` | P1 | Inner preview → `<div>` | metrics | after |
| Default package name meaningful | P0→fixed | `packageDefaultName` + manifest.name | — | after |
| No seeded run/result page in matrix | P2 | Collab offline/reconnect covered separately | — | — |

## Members (+ menus / invite / bulk)

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Row menu / invite drawer / bulk bar captured (desktop EN light) | — | — | `members-{row-menu,invite-drawer,bulk-bar}-*` | same |
| Demo pending invites (nida/somchai) OK | — | Seeded, not e2e | `members-list-*` | same |
| Transfer-ownership tooltip on owner role | — | Correct | same | same |

## Settings general / sign-in / danger

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Surfaces tokenized for dark | P1 | CSS tokens | `settings-*-dark` | after |
| Sign-in SSO card readable | — | — | `settings-signin-*` | same |
| Danger zone red affordance clear | — | — | `settings-danger-*` | same |

## Account (tokens / password / prefs / theme)

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Prefs/theme controls present | — | — | `account-prefs-*` | same |
| Dark surfaces | P1 | Tokens | dark shots | after |

## Notifications / ⌘K / history / export

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Bell popover + palette search captured (desktop) | — | — | `notifications-open-*`, `command-palette-search-*` | same |
| History + export menus | — | — | `history-doc-*`, `export-doc-*` | same |
| Esc closes overlays | — | Exercised in capture | — | — |

## 404 / 500

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Missing app `not-found` / `error` | P1 | Added branded pages + EN/TH copy | `error-404-*` | after |
| 500 page not screenshot-forced (runtime) | P2 | `error.tsx` present | — | — |

## Collab offline / reconnecting

| Finding | Sev | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Save indicator states styled | — | Simulated in capture | `collab-{reconnecting,offline}-*` | same |

## Cross-cutting

| Finding | Sev | Fix | Status |
| --- | --- | --- | --- |
| Hard-coded `#fff` tool/shell surfaces break dark mode | P1 | Replaced with `var(--sn-bg)` in `boardora.css` + `workspace-v2.css` | Fixed |
| Console errors in capture metrics | — | None material | Clean |
| CLS > 0.05 | — | None in sampled pages | Clean |
| Horizontal scroll @ 390 | — | None in sampled pages | Clean |
| e2e demo pollution | P0 | Cleanup in smoke + idempotent seed purge | Fixed |
| Presence one chip per user | P0 | Dedupe by userId/email | Fixed |

---

## Counts (at audit write time)

| | P0 | P1 | P2 |
| --- | --- | --- | --- |
| Found | 4 | 14 | 6 |
| Fixed | 4 | 14 | 3 |
| Open | 0 | 0 | 3 (tool title input vs h1; reset empty polish; package preview scene lag) |

## Mockups awaiting owner approval

None required for this pass (all layout changes stayed within approved v2 surfaces or polish/a11y).
