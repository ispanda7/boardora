# Boardora · Brand & UX R0

**BOARDORA-R0-BRAND** · Brand (Frontend Design) · 4 Dec 2026 (rev after Product review)  
**Due:** 6 Dec 2026 17:00 (Asia/Bangkok)  
**Status:** Product-accepted base for R0 · edits applied · internal · not for publishing · no production code  
**Sources:** `docs/BOARDORA-R0-PLAN.md`, `README.md` (latest), `Shared/excalidraw/brand/` (Boardora + B Connector, SaaS first)  
**Product review:** 4 Dec 2026 — layered positioning, 5-screen path, wireframes, and A1–A10 accepted as R0 base; §8 decided; copy/wireframe/a11y notes below applied. A1–A10 not yet tested on a real UI (review was document-only).  
**Web UI stack (user, 4 Dec):** **React.js** for UI + **Tailwind CSS** for styling, wired to Boardora design tokens (`boardora.css` / `--sn-*`). Boardora Web uses Next.js + React.js + TypeScript + Tailwind CSS. The Boardora SaaS Platform UI uses React.js + TypeScript + Tailwind CSS.

---

## 0. Scope and rules

| Do | Don't |
|---|---|
| Study and design the R0 path: Project → Board → Linked Doc → Review Context Package → Result | Write production app code |
| Reuse Boardora / B Connector / tokens / EN+TH voice from the brand kit | Publish, buy domains, file trademarks, or contact anyone outside |
| Use made-up startup examples only | Use LPN, customer, or employer names, logos, or data |
| Separate *upstream whiteboard capabilities* (must be re-checked on the Rocket build before any customer claim) from *R0 pilot / hypothesis copy* (agent path — test labels only) | Promise AI, DevOps, Figma-parity, or self-hosting in customer-facing launch copy |

**lpn-mcp work stays higher priority.** This file is research/design only.

---

## 1. Approaches considered

| Approach | What it means | Trade-off | Pick? |
|---|---|---|---|
| **A · Keep whiteboard brand only; hide Design-to-Code** | Marketing and UI stay “shared board”; Context Package is a quiet power feature | Honest to today’s claims, but R0’s reason to exist (board → build-ready work) never appears in the product story | No for R0 UX — users won’t understand the path |
| **B · Replace brand with “Idea-to-Production / all engines”** | Lead with Excalidraw+Notion+Miro+Figma+Canva+Coder+DevOps | Matches the long README vision; breaks claim discipline in `copy.md` §0 and over-promises before proof | No for R0 |
| **C · Layered positioning** | Keep Boardora as the whiteboard product brand; add an R0 *job* layer: “from idea board to build-ready work” for the one path we will test. Full multi-engine story stays in blueprint docs, not UI chrome | Users see one clear path; brand kit and WCAG tokens stay; no AI hype in primary UI | **Yes (Product accepted)** |

**Why C:** R0 plan already chose the single path to prove and the test lines. Existing brand decisions (name, B Connector, SaaS, EN first / TH second, tagline) stay. We only extend *job* and *screen flow* for the experiment.

---

## 2. Positioning (adjusted for R0)

### 2.1 What stays (brand kit v1.0)

- **Name:** Boardora · lock-up **Boardora by Rocket Platform**
- **Visual:** direction **B · Connector** (note square → connector → Rocket blue dot)
- **Delivery:** **SaaS first** (self-host later option only; never lead with it)
- **Tagline (product brand):** Think on the same board. / คิดบนบอร์ดเดียวกัน
- **Audience:** founders and small product/eng/design teams (2–50), startups worldwide
- **Languages:** English first; Thai as a full second language
- **Tokens / type / contrast:** `Shared/excalidraw/brand/tokens/boardora.css`, fonts, `contrast.md` (0 AA failures)

### 2.2 What R0 adds (hypothesis layer — pilot test copy only)

| | EN (pilot test) | TH (pilot test) |
|---|---|---|
| **Job line** (R0 plan) | From idea board to build-ready work. | จากบอร์ดไอเดียสู่งานที่พร้อมพัฒนา |
| **Where it sits** | On **Project home** and **Review** in the private MVP (Product §8.1) — never inside the logo, never instead of the tagline | same |
| **One-sentence product (R0 internal)** | Boardora is where a startup team draws the idea, links it to written requirements, and packages a versioned context for an AI coder to work from — then checks the result against acceptance criteria. | Boardora คือที่ที่ทีมสตาร์ทอัพวาดไอเดีย ผูกกับข้อกำหนดที่เขียนไว้ แล้วจัดชุดบริบทตามเวอร์ชันให้ AI Coder นำไปทำต่อ — จากนั้นตรวจผลกับเกณฑ์รับงาน |

**Label:** Any UI string that mentions an agent, Context Package send, or Design-to-Code handoff is **pilot test copy** until the Rocket build proves the behaviour. Do not treat it as launch marketing.

**Claim fence**

| May say in R0 UI / research materials | Must not say yet |
|---|---|
| Link a board object to a doc section; review what will be sent; send a versioned Context Package (pilot); show agent status and result against criteria | “AI-powered”, “unlimited agents”, “replaces Figma/Notion/Miro”, “deploy to production”, “your data never leaves”, feature parity with five vendors |
| **Plan & review first** as the **only** R0 send mode | “Generate prototype only”, multi-agent picker, or “Implement immediately” in R0 wireframes (later phases only) |
| Whiteboard capabilities listed in `copy.md` §0 **only after** re-check against the Rocket build | Any §0 row marked ✗ / ◐ until verified on Rocket |

Upstream whiteboard features in `copy.md` §0 are **not** “proven Boardora claims” — they are upstream capabilities that must be verified on Rocket’s own build before customer-facing use (Product).

### 2.3 Competitive frame (for UX, unverified competitor details)

Boardora R0 is not “five apps in one menu.” It is **one workspace object graph** where Board and Doc share IDs and versions, and the Context Package is the handoff surface. Miro/Notion/Figma remain references for editors; Cursor/Claude Code remain references for *consumers* of the package — Boardora owns the package and the review step.

---

## 3. Voice EN / TH (R0 screen copy)

Follow `copy.md` voice: clear, warm, grounded. Verb-led. No jargon without a first explanation.

### 3.1 Core terms (additions for R0)

| Use EN / TH | Don’t use | Note |
|---|---|---|
| project / โครงการ | workspace (in UI chrome — keep “workspace” for the account container only) | top container in R0 path |
| board / บอร์ด | canvas, drawing | same as brand kit |
| linked doc / เอกสารที่เชื่อม | wiki page alone | doc that references board object IDs |
| context package / ชุดบริบท | prompt dump, zip of screenshots | versioned, structured handoff |
| **version / เวอร์ชัน** | รุ่น, revision (in UI), snapshot (unless restoring history) | **one word across the whole flow** (Product); show ID + timestamp |
| package id / รหัสชุดบริบท | — | immutable content pin |
| run id / รหัสรัน | — | one execution of a package |
| acceptance criteria / เกณฑ์รับงาน | “done when it looks right” | must be listed before send |
| review before send / ตรวจก่อนส่ง | fire-and-forget | only mode in R0 |
| result / ผลงาน | “magic output” | ties back to criteria; split agent-reported vs human-confirmed |

### 3.2 Sample microcopy (customer-facing candidates)

| Spot | EN | TH |
|---|---|---|
| Empty project | Create a board to start thinking out loud. | สร้างบอร์ดเพื่อเริ่มคิดออกมาให้เห็น |
| Link object → doc | Link this shape to a requirement. | เชื่อมรูปนี้กับข้อกำหนด |
| Broken link | This board object is missing or you can’t open it. | วัตถุบนบอร์ดหายไป หรือคุณเปิดไม่ได้ |
| Review header | Review context package · version {id} | ตรวจชุดบริบท · เวอร์ชัน {id} |
| What agent sees *(pilot test)* | Included: board objects (3), requirements (2), criteria (4). Not included: comments, other projects. | รวม: วัตถุบนบอร์ด (3), ข้อกำหนด (2), เกณฑ์ (4). ไม่รวม: ความคิดเห็น, โครงการอื่น |
| Permission denied (send) | You can edit this project but not send to an agent. | คุณแก้ไขโครงการนี้ได้ แต่ส่งให้ agent ไม่ได้ |
| Permission denied (package view) | This package isn’t shared with you. | ชุดบริบทนี้ยังไม่ได้แชร์ให้คุณ |
| Version changed | Board or doc changed since you pinned versions. Refresh and review again before send. | บอร์ดหรือเอกสารเปลี่ยนหลัง pin เวอร์ชัน รีเฟรชแล้วตรวจใหม่ก่อนส่ง |
| Send confirm *(pilot test)* | Send package {pkg} (pinned versions above) to {agent}? | ส่งชุด {pkg} (เวอร์ชันที่ pin ไว้) ให้ {agent}? |
| Result fail | 2 of 4 criteria unmet (agent report). Confirm or reject. | ไม่ผ่าน 2 จาก 4 เกณฑ์ (รายงานจาก agent) ยืนยันหรือปฏิเสธ |
| Loading | Building the package from pinned versions… | กำลังสร้างชุดจากเวอร์ชันที่ pin… |
| Error | Couldn’t build the package. Nothing was sent. Try again. | สร้างชุดไม่สำเร็จ ไม่ได้ส่งอะไร ลองอีกครั้ง |

**Removed (Product):** do not promise “You can cancel until it starts” / “ยกเลิกได้จนกว่าจะเริ่ม” until that behaviour is verified.

### 3.3 Tone for agent / technical labels

- UI labels stay human (“Context package”, “Acceptance criteria”).
- File/schema names stay English machine case in the package (`manifest.json`, `requirements/PRD.md`) — show both in Review: human title + path.
- Never put secrets, tokens, or real repo credentials in package previews.
- Mark agent-related strings as pilot test in specs and review checklists.

---

## 4. Primary flow: Project → Board → Linked Doc → Review Context Package → Result

### 4.1 Happy path (one team, one project)

```mermaid
flowchart LR
  P[Project] --> B[Board]
  B --> D[Linked Doc]
  D --> R[Review Context Package]
  R --> S[Send creates run]
  S --> X[Result vs criteria]
  X -->|same package| S
  X -->|edit context| R
  X -->|revise board/doc| B
```

| Step | User job | System must show | Version rule |
|---|---|---|---|
| **1. Project** | Open or create the container; see boards/docs/tasks at a glance | Name, members, last activity; job line; empty state CTA | Project id stable |
| **2. Board** | Draw / place objects that will become references | Object id on select; **Objects list** (keyboard); selection count; “Link to doc” | Board scene **version** bumps on save |
| **3. Linked Doc** | Write requirements; attach board object refs inline | Backlinks; stale/missing ref state; “Open on board” | Doc **version** independent; link stores object id + board version at link time |
| **4. Review Context Package** | See exactly what an agent will receive and who can send | Checklist with **version** pins; exclusions; single agent; Plan & review only; permission | Package is **immutable** once created: pins source versions (board, doc). Same content → same package id |
| **5. Result** | Compare agent output to acceptance criteria | Pass/fail per criterion; **package id + run id**; agent-reported vs human-confirmed; links to preview/PR if any | **Re-run same package** → new **run id**, same package. **Edit context** → new package. Result points to **both** ids |

### 4.2 Package id vs run id (Product §4)

| Concept | Meaning |
|---|---|
| **Package** | Fixed set of pinned source versions + inclusions. Content-addressed; editing inclusions or pins creates a **new** package |
| **Run** | One execution of a package by an agent. Re-running keeps the package, allocates a new run id |
| **Agent-reported result** | What the agent returned (status, files, criterion self-check) |
| **Human-confirmed result** | What a person accepts or rejects against criteria — stored separately from the agent report |

### 4.3 Who sees what (Product §8.3)

| Role (R0 simple) | Project | Board / Doc | Package / Result | Send |
|---|---|---|---|---|
| Viewer | ✓ | ✓ read (if source ACL allows) | ✓ only after **Sender explicitly shares** that package/result, still limited by source-data rights | ✗ |
| Editor | ✓ | ✓ edit | ✓ build **draft** packages; **no** send; no view of unshared packages they didn’t create | ✗ |
| Sender (project lead) | ✓ | ✓ | ✓ create, share, send | ✓ |
| Agent (service identity) | scoped read via MCP/API | only objects in package scope | n/a | n/a — writes agent-reported result on a run only |

Enforce the same rules in **UI, API, and MCP**. An Editor without send rights must not get a working Send control (disabled + reason, not hidden as if the feature is missing). Agent identity ≠ user identity in the audit line.

### 4.4 States every step must design for

| State | Behaviour |
|---|---|
| **Empty** | One short verb CTA; no fake “Live” or zeroed metrics that look like success |
| **Loading** | Skeleton or explicit “Loading…”; don’t reuse empty copy |
| **Error** | What failed, what was *not* done (e.g. “Nothing was sent”), one recovery action |
| **Forbidden** | Explain *which* permission is missing; don’t pretend the feature is absent |
| **Stale link** | Board object deleted or inaccessible: keep the ref visible as broken, offer unlink or replace |
| **Version drift (Product §8.4)** | If a pinned board/doc **version** changes or send permission is revoked while reviewing: **block send**, show what changed, require refresh + review again before confirm |

---

## 5. Starter wireframes (text)

Viewport notes: desktop **1440**, tablet **820**, mobile **390**. Light theme default. Brand: Inter Tight / IBM Plex Sans Thai; primary actions use `--sn-primary` (not accent yellow for text).  
Sticky action bars must **not cover focus** or the last interactive control (Product §§5–6).

### 5.1 Project home (1440)

```
┌─ Boardora          [Project ▾ Acme Pilot]     [Invite] [⚙] ─┐
│  From idea board to build-ready work.                        │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐         │
│  │ Boards     1 │ │ Docs       1 │ │ Packages   0 │         │
│  └──────────────┘ └──────────────┘ └──────────────┘         │
│  Boards                                                      │
│  · Product flow v0          Edited 2h ago · You              │
│  Docs                                                        │
│  · PRD — signup             2 links to board                 │
│  [ + New board ]  [ + New doc ]  [ Review package… ]         │
└──────────────────────────────────────────────────────────────┘
```

Mobile (390): cards stack; job line under title; primary CTA “New board” in a bottom bar with safe padding so focusable controls above stay reachable.

### 5.2 Board — desktop (1440)

```
┌─ ← Project   Product flow v0          [Share] [⋯] ───────────┐
│ [Select] [Hand] [Rect] [Text] …         Version 14 · Saved   │
│ ┌─────────────────────────────┐ ┌─ Objects (keyboard) ─────┐ │
│ │  ···· dot grid ····         │ │ ○ obj_03 Signup          │ │
│ │     ┌──────────┐            │ │ ● obj_08 Verify          │ │
│ │     │ Signup   │──▶ Verify  │ │ [ Link selected to doc ] │ │
│ │     └──────────┘            │ │ [ Copy id ]              │ │
│ └─────────────────────────────┘ └──────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

Objects list is the **keyboard path** to select and link without using the drawing surface (Product).

### 5.2b Board — tablet (820) / mobile (390)

```
┌─ ←  Product flow v0     v14 · Saved ─┐
│ [Select] [Hand] [Rect] …             │
│ ┌─ Board ──────────────────────────┐ │
│ │  (canvas — may be scrolled)      │ │
│ └──────────────────────────────────┘ │
│ Objects                              │
│ ● obj_08 Verify                      │
│ ○ obj_03 Signup                      │
│ [ Link to doc ]  [ Copy id ]         │
└──────────────────────────────────────┘
```

### 5.3 Linked doc — desktop

```
┌─ ← Project   PRD — signup               Version 6 · Saved ─┐
│ # Sign-up                                                   │
│ Users must verify email before the first board is created.  │
│ Related on board: [obj_08 Verify ✦]  [obj_03 Signup]        │
│                                                             │
│ ## Acceptance                                               │
│ - [ ] Email verify blocks board create                      │
│ - [ ] Error copy matches EN/TH keys                         │
│                                   [ Open Review package ]   │
└─────────────────────────────────────────────────────────────┘
```

Broken chip: `[obj_08 Verify · missing]` + tooltip from §3.2.

### 5.3b Linked doc — mobile (390)

```
┌─ ←  PRD — signup          v6 ─┐
│ # Sign-up                      │
│ …body…                         │
│ On board                       │
│ [obj_08 Verify] [obj_03]       │
│ Acceptance                     │
│ ☐ Email verify blocks…         │
│ ☐ Error copy EN/TH…            │
│ ┌────────────────────────────┐ │
│ │   Open Review package      │ │  ← sticky; pad content above
│ └────────────────────────────┘ │
└────────────────────────────────┘
```

### 5.4 Review Context Package (R0: one mode, one agent)

```
┌─ Review context package                                      │
│  From idea board to build-ready work.                        │
│  Pins: board v14 · doc v6 · package draft                    │
│                                                              │
│  Included                              │ Not included         │
│  ✓ Board objects (2)  obj_03, obj_08 │ ○ Comments            │
│  ✓ Requirements (1)   PRD — signup   │ ○ Other projects      │
│  ✓ Criteria (2)                      │ ○ Secrets / .env      │
│                                                              │
│  Agent: OpenBot (fixed for R0 pilot)                         │
│  Mode: Plan & review first                                   │
│                                                              │
│  You are about to send the pinned versions above.            │
│  [ Cancel ]                              [ Send package ]    │
└──────────────────────────────────────────────────────────────┘
```

No “Generate prototype only” and no multi-agent dropdown in R0 (Product §8.2).

### 5.4b Version changed / permission revoked

```
┌─ Review blocked                                              │
│  ⚠ Board version changed: pinned v14 → current v15           │
│    or: Send permission was removed                           │
│  What changed: board “Product flow v0”                       │
│  [ Refresh pins & review again ]          [ Cancel ]         │
│  (Send disabled)                                             │
└──────────────────────────────────────────────────────────────┘
```

### 5.4c Editor without send rights

```
┌─ Review context package (draft)                              │
│  …same checklist…                                            │
│  [ Send package — you need Sender rights ]  (disabled)       │
└──────────────────────────────────────────────────────────────┘
```

### 5.5 Result — desktop

```
┌─ Result · package pkg_19 · run run_04 ← board v14 / doc v6   │
│  Agent OpenBot · Plan & review · Agent report: finished      │
│                                                              │
│  Criteria (agent report)     Human confirm                   │
│  ✓ Email verify blocks…      [ Accept ] [ Reject ]           │
│  ✗ Error copy EN/TH…         [ Accept ] [ Reject ]           │
│                                                              │
│  [ Open preview ]  [ Open plan ]  [ Update doc ]             │
│  [ Re-run same package ]  [ Edit package… ]                  │
└──────────────────────────────────────────────────────────────┘
```

Re-run → new run id, same package. Edit package → new package id.

### 5.5b Result — tablet/mobile + unshared viewer

```
┌─ Result  pkg_19 / run_04 ─┐
│ Agent report · finished    │
│ ☐ confirm each criterion   │
│ …                          │
│ [ Re-run ] [ Edit pkg ]    │
└────────────────────────────┘

Viewer without share:
┌─ Not shared                │
│ This package isn’t shared  │
│ with you.                  │
│ [ Back to project ]        │
└────────────────────────────┘
```

---

## 6. Accessibility criteria (R0 gate)

Inherit brand kit contrast (`contrast.md`: **0 failures** at WCAG 2.2 AA for listed pairs). R0 UI must also meet:

| ID | Criterion | How we check |
|---|---|---|
| A1 | Text contrast ≥ 4.5:1; UI component contrast ≥ 3:1 in light and dark | Reuse token pairs; no yellow/rocket-blue as text on white |
| A2 | Focus visible on all interactive controls (`--sn-focus`); never `outline: none` without replacement | Keyboard tab through Project → … → Result |
| A3 | Full path usable by keyboard only — **Objects list** to select/link without the canvas; “Link to doc” button | Manual + scripted tab order |
| A4 | Empty / loading / error / forbidden are **distinct** strings and roles (`status` / `alert`) | Screen reader spot-check; no “no items” while loading |
| A5 | Status is not colour alone (criteria pass/fail: icon + text) | Greyscale check |
| A6 | Hit targets ≥ 44×44 CSS px on 390 width for primary actions; sticky bars leave focusable content clear | Mobile wireframe measure |
| A7 | `lang` switches with UI language; Thai line-height uses `--sn-leading-thai` | i18n pass |
| A8 | Dialogs (Review, Send confirm, version-block): focus trap, Esc closes, return focus to invoker | Same pattern as admin-console a11y lessons |
| A9 | Package review lists expose name + **version** + inclusion state to AT (not icon-only) | axe + SR |
| A10 | Reduced motion: no required animation to understand send progress | `prefers-reduced-motion` |

**When a prototype exists:** re-test A1–A10 on real screens in **EN and TH**, **light and dark** (Product). Document review alone does not count as a11y pass.

**Out of scope for R0 a11y proof:** full canvas drawing parity with Excalidraw’s own a11y (we inherit host editor constraints and document gaps in the Master Blueprint).

---

## 7. Visual system reuse

Use the [Rocket Platform website](https://www.rocket-platform.com/) as the parent visual reference for Boardora Web: near-black surfaces, light text, ice-blue accents, Inter Tight and original connector imagery. Carry the shared tokens into the SaaS light and dark themes. Keep the B Connector mark.

### 7.1 Web / SaaS UI stack (locked — user 4 Dec, replaces earlier “proposal” note)

| Surface | Stack |
|---|---|
| **Boardora Web** | **Next.js + React.js + TypeScript + Tailwind CSS** |
| **Boardora SaaS Platform UI** | **React.js + TypeScript + Tailwind CSS** |

| Layer | Requirement | Note |
|---|---|---|
| Styling | Tailwind CSS + Boardora design tokens | Map token CSS variables into Tailwind theme; do not invent a parallel palette |
| Tokens source | `Shared/excalidraw/brand/tokens/boardora.css` | Keep `--sn-*` prefix for now |
| Parent brand look | [rocket-platform.com](https://www.rocket-platform.com/) | Near-black / ice-blue / Inter Tight for Web family feel; SaaS stays light-default + B Connector |
| Product brand | Boardora by Rocket Platform / B Connector | Unchanged |

Canonical: `docs/MASTER-BLUEPRINT-R0.md` + README. Screen layouts in this doc stay agnostic; implementation notes target the stacks above.

### 7.2 Brand assets

| Asset | Path | R0 use |
|---|---|---|
| Mark / lock-ups | `Shared/excalidraw/brand/logo/` | App chrome, sign-in later |
| Icons / favicon | `Shared/excalidraw/brand/icons/` | PWA later |
| Tokens | `Shared/excalidraw/brand/tokens/boardora.css` | Apply to all new React.js screens through Tailwind CSS and keep the `--sn-*` prefix for now |
| Guideline | `Shared/excalidraw/brand/guideline/boardora-brand-guideline.pdf` | Voice + logo clear space |
| Copy claims | `Shared/excalidraw/brand/copy.md` | Fence for marketing; R0 job line is pilot test copy |

**Look-and-feel rule (unchanged):** do not look like Notion doc chrome or Miro yellow-tile sticky UI. Signals: connector line, note square, dot grid, parent blue dot.

---

## 8. Product decisions (locked 4 Dec 2026)

1. **Job line** on Project home **and** Review in the private MVP (to test understanding).
2. **R0 send mode:** Plan & review first **only**. Remove “Generate prototype only” and multi-agent UI from R0 wireframes.
3. **Viewer** sees a package/result only after the **Sender shares** it explicitly; still bound by project scope and source-data ACL; same rule in UI/API/MCP; Editor without send stays blocked from Send.
4. **Block send** when pinned **versions** change or send permission is revoked; show the change; require refresh + review before confirm.

Brand defaults from the draft are superseded by this section.

---

## 9. Done means (this ticket)

- [x] Positioning layered on existing Boardora / B Connector / SaaS kit  
- [x] Voice EN/TH + term list for the R0 path  
- [x] Screen sequence Project → Board → Linked Doc → Review → Result with version pins, package/run ids, permissions  
- [x] Starter wireframes (desktop + tablet/mobile + forbidden/version-drift)  
- [x] Accessibility gate A1–A10 (criteria written; **not** yet tested on real UI)  
- [x] Product review recorded and edits applied  

**Next:** feed into Master Blueprint UX section; no production implementation until Blueprint approval (R0 plan).

---

## 10. Evidence index

| Item | Location |
|---|---|
| This doc | `D:\dev\20-products\boardora\design\brand-and-ux-r0.md` |
| R0 plan | `D:\dev\20-products\boardora\docs\BOARDORA-R0-PLAN.md` |
| Brand kit | `C:\Users\sgweerasak\OpenBot\Shared\excalidraw\brand\` |
| Contrast | `Shared\excalidraw\brand\contrast.md` |
| Product review | message 4 Dec 2026 (layered positioning + §8 + §§0,2–6 edits) |
