# บันทึกความคืบหน้า Boardora

## 2026-12-07 02:17 น. (เวลาไทย)

### M6 — enterprise UX audit ทุกหน้า (ยังไม่ commit)
- แก้ P0 ก่อนถ่ายภาพ: CollaborationCaret CSS, purge e2e artefacts + cleanup ใน smoke, presence dedupe ต่อ user, ชื่อแพ็กเกจ `Launch PRD · vN`, dark pkg-strip/tokens
- BEFORE/AFTER: desktop/tablet/mobile × EN/TH × light/dark → `C:\Users\sgweerasak\grokbot-shots\boardora\ux-audit\` (326+326 PNG) + `manifest.json`
- เอกสาร `docs/UX-AUDIT-ENTERPRISE.md`; แก้ landmark/login main, not-found/error, contrast ของ comment ที่ resolve แล้ว
- Checks: typecheck + vitest 216 + e2e (+axe) + gitleaks; `/` → 200
- สถานะเต็ม: `D:\dev\grokbot\tempfile\full\M6-status.md`


## 2026-12-07 01:23 น. (เวลาไทย)

### M5 — final verification + screenshots (ยังไม่ commit)
- แก้ rename บอร์ด/ชื่อเอกสารตอน collab เปิด: metadata-only PUT ไม่ 409 เมื่อ revision ถูก bump โดย Hocuspocus; client retry ชื่อเมื่อ conflict; e2e รอ PUT rename
- Presence: รวมแท็บ/เซสชันอื่นของ user เดียวกันใน avatar bar (เดิมกรองทิ้ง)
- Checks: typecheck + vitest 213 + e2e (+axe) + gitleaks; `/` → 200; collab `:3101` + Mailpit `:8025`
- ภาพจริง 21 ฉาก × desktop 1440×900 + mobile 390×844 → `C:\Users\sgweerasak\grokbot-shots\boardora\full\` + `manifest.json` (42 PNG)
- อัปเดต `docs/design-phase/OWNER-DECISIONS.md` (remaining decisions + recommendations)
- สถานะเต็ม: `D:\dev\grokbot\tempfile\full\M5-status.md`

## 2026-12-07 01:06 น. (เวลาไทย)

### M4 — remaining PRD features (ยังไม่ commit)
- History: แผงเวอร์ชันบอร์ด/เอกสาร (list / preview / restore→revision ใหม่ / manual snapshot); diff สรุปบล็อกเอกสาร; package compare any two
- Export/import: doc MD+HTML; board PNG/SVG/`.excalidraw`; package JSON+MD; workspace zip (owner/admin); import `.excalidraw` + Markdown
- Search: `search_text` + tsvector/trigram; ⌘K กลุ่มผล + highlight; ตามสิทธิ์สมาชิก
- Auth: forgot/reset password (Mailpit, token 30 นาทีใช้ครั้งเดียว), change password + PAT ที่ `/account`; remember me คงเดิม
- Theme toggle light/dark (prefs + localStorage + script กัน FOUC); TipTap tables; doc templates PRD/Spec/Meeting; F-BOARD-5 note→doc links sync
- CSP Report-Only + `POST /api/v1/csp-report` (สรุปไม่มี PII); PAT Bearer บน GET board/doc/package; MCP/repo-write นอกขอบเขต
- Gap polish spacing Home/Members/Workspaces + Thai density
- Checks: typecheck + vitest 213 + e2e (+axe) + gitleaks; `/` → 200
- สถานะเต็ม: `D:\dev\grokbot\tempfile\full\M4-status.md`

## 2026-12-07 00:24 น. (เวลาไทย)

### M3 — realtime collaboration (Hocuspocus / Yjs) (ยังไม่ commit)
- Collab server `apps/web/collab/server.mjs` บน `0.0.0.0:3101` (`pnpm collab`); Y state ใน `collab_docs`; `onStoreDocument` เขียน `docs.content` / `boards.scene` + bump revision + refs
- Ticket `GET /api/v1/collab/ticket?doc=…` (HMAC จาก `app_secrets.collab_hmac`); editors+ เขียน, commenter/viewer/sender read-only
- Docs: TipTap Collaboration + CollaborationCaret; Boards: Y.Map + reconcileElements + awareness/collaborators
- SaveIndicator: Live / Reconnecting… / Offline; SSE `GET /api/v1/notifications/stream` + poll fallback
- ทดสอบ: unit ticket/reconcile/readOnly; e2e สอง context sync doc+board ≤5s + viewer อ่านอย่างเดียว; typecheck + vitest 171 + gitleaks; พอร์ต 3101 ต้องกฎไฟร์วอลล์แบบ Tailscale เหมือน 3100 (owner)
- สถานะเต็ม: `D:\dev\grokbot\tempfile\full\M3-status.md`

## 2026-12-07 00:16 น. (เวลาไทย)

### M2 — real SSO via Keycloak OIDC (ยังไม่ commit)
- OIDC Authorization Code + PKCE + state + nonce (`openid-client` v6) ต่อ `KEYCLOAK_ISSUER`; routes start/callback; flow cookie เข้ารหัสด้วย `app_secrets` / `SESSION_SECRET`
- `user_identities` + ลิงก์ identity (login / link email / JIT เมื่อ invite หรือ `sso_signup`); หน้า ask-admin เมื่อไม่มีสิทธิ์
- Settings → Sign-in v2: การ์ด SSO/OIDC จริง (issuer + client id), Test = discovery+JWKS, Require SSO, รายการเซสชัน + revoke + ป้าย SSO
- Login: Continue with SSO; owner break-glass เมื่อบังคับ SSO; logout เรียก Keycloak `end_session_endpoint`
- ทดสอบ: unit pkce/claims/link; e2e SSO ด้วย KEYCLOAK_TEST_*; typecheck + vitest 157 + gitleaks; `/` → 200
- สถานะเต็ม: `D:\dev\grokbot\tempfile\full\M2-status.md`

## 2026-12-06 23:40 น. (เวลาไทย)

### M1 — roles, mailer, invites, notifications, gap fixes (ยังไม่ commit)
- Roles: เพิ่ม `admin` / `commenter`; ขยาย `CAPS` (comment, manage_settings, transfer_ownership) + unit test ทุก role×action; migration CHECK แบบ idempotent
- Transfer ownership (owner → เป้าหมายเป็น owner, ตัวเองเป็น admin); admin จัดการสมาชิกได้ แต่ดู sign-in อย่างเดียว / ไม่แก้ SSO secrets
- Mailer: `src/lib/server/mailer.ts` (SMTP Mailpit / log fallback) + เทมเพลต EN/TH (invite, mention, comment, password-reset สำหรับ M4)
- Invites: เก็บ `message`, ส่งอีเมลลิงก์ `/join/<token>`; invite_links; notifications + user_prefs; bell poll 30s
- Members ⋯ menu; activity เป็นประโยค EN/TH; ลบ AuthConfigForm/WorkspaceSubnav; `?empty=1` (dev); FAB ไม่ทับ bulk bar
- Checks: typecheck + vitest 144 ผ่าน; e2e (+ Mailpit invite) ผ่าน; gitleaks ไม่มี leak; `/` → 200 บน :3100
- สถานะเต็ม: `D:\dev\grokbot\tempfile\full\M1-status.md`

## 2026-12-06 21:50 น. (เวลาไทย)

### Workspace-v2 ในแอป (ยังไม่ commit)
- Shell: sidebar 240↔64 rail (localStorage), ⌘K palette, top bar, mobile drawer + bottom tabs; เอา pill tabs / Back link ออกจากหน้า non-tool
- หน้า: workspaces list v2, Home v2 (pipeline / attention / recent thumbs / activity / checklist), Members v2 + Invite drawer + RoleDropdown, Settings (General/Members/Sign-in/Danger), redirect `/auth` → `/settings/sign-in`
- API: `GET /home`, `GET /search`, stars CRUD, invite resend/revoke, member remove, rename; ตาราง `stars`
- Role mapping: mockup Admin→owner, Editor→editor, Viewer→viewer; Commenter ไม่มี; เก็บ sender/agent
- i18n EN/TH + parity test; vitest 95; e2e smoke ผ่าน; gitleaks 0; ภาพใน `grokbot-shots/boardora/build/`
- ค้าง: workspaces-empty shots (เดโมมี workspace เสมอ), overflow ⋯ บนสมาชิก, invite message ยัง UI-only, Account nav ใน list mode

## 2026-12-06 21:12 น. (เวลาไทย)

### Fix seed board rendering + demo hygiene (ยังไม่ commit)
- AC-01: heading/body เป็น free text (ไม่ bind กับ container) พร้อม padding ≥16px; sticky wrap 3 บรรทัดสมดุล
- ExcalidrawCanvas: `scrollToContent` fit-to-viewport บน first load ของบอร์ดที่แก้ไขได้ (เมื่อมี elements และยังไม่ pan)
- Ref labels: `boardElementLabel` + server resolve ใช้ `ref_label`/ข้อความในการ์ด แทน type เช่น "rectangle"
- Comments: `DELETE /api/v1/docs/:id/comments/:commentId` (author/owner); e2e ลบคอมเมนต์ตัวเอง; migration `purge-e2e-comments-v1/v2`
- Workspace-v2 mockups (design/mockups/*-v2.html, PNGs ใน grokbot-shots) — อนุมัติแล้ว กำลังลงมือในแอป
- typecheck + vitest 74 ผ่าน; ยังไม่ commit

## 2026-12-06 20:05–20:14 น. (เวลาไทย)

### Polish / MinIO / harden / a11y / tests (ยังไม่ commit)
- Seed: ขยายการ์ด AC-01 (แพตช์ `idea-board-v2d`) และเปลี่ยนหัวข้อแรกของ Launch PRD เป็น `Goal` เมื่อยังเป็นข้อความซ้ำเดิม (แพตช์ `prd-heading-v1`)
- รูป: `src/lib/server/storage.ts` เลือกไดรเวอร์ S3 (MinIO) หรือ local; คอลัมน์ `images.storage_driver`; GET ใส่ ETag / nosniff / Content-Disposition; smoke ยืนยันไดรเวอร์ **s3** + HeadObject ใน bucket `boardora`
- Hardening: security headers ใน `next.config.ts`, rate limit ล็อกอิน (นับเฉพาะครั้งที่ล้มเหลว) 10/5 นาที → 429, CSRF middleware, จำกัด body PUT 5 MB → 413
- a11y: axe-core ใน e2e, แก้ label-in-name / minimap role, prefers-reduced-motion สำหรับ skeleton, Esc ปิดเมนูบอร์ด
- ทดสอบ: typecheck ผ่าน, vitest 67/67, e2e ผ่าน; dev ฟัง 0.0.0.0:3100
- เอกสาร: ส่วน Post-MVP ใน `OWNER-DECISIONS.md`; สถานะเต็มใน `D:\dev\grokbot\tempfile\cursor-next-status.md`
- ยังไม่ commit / ไม่ push
- ค้าง: CSP enforcing (ข้ามเพราะเสี่ยงพัง Next/Excalidraw/TipTap), SSO จริง, deploy

## 2026-12-06 18:19–18:37 น. (เวลาไทย)

### ปิดช่องว่างที่เหลือของ v2 (ยังไม่ commit)
- PUT บอร์ด/เอกสารรองรับ name/title (base_revision + 409) ชื่อบนแถบบนบันทึกแบบ debounce
- Seed Idea board (แพตช์ idempotent idea-board-v2/v2b/v2c): เฟรม Launch path, สติกกี้, การ์ด AC-01 ลิงก์ข้อกำหนด (`DEMO.objectOnBoard`), คอนเน็กเตอร์, การ์ด Send to AI coder, วงกลม
- พื้นจุด (dot grid) แทนกริดเส้นของ Excalidraw
- ป้าย Linked ยึดมุมล่างซ้ายของการ์ด AC-01 ตามแพน/ซูม (offset สัมพันธ์กับกรอบแคนวาส)
- Comments rail จริงใน dev-db: สร้าง/รายการ/แก้แล้ว; มีคอมเมนต์ตัวอย่างของ Mali
- Package GET ส่งชื่อรายการ + พรีวิวรายการแรก; skeleton; พรีวิว fit ฉาก; Compare-last API และปุ่มเมื่อมีชุดก่อนหน้า
- แก้ลูป fetch refs ใน DocEditor
- ทดสอบ: typecheck ผ่าน, vitest 58/58, e2e smoke ผ่าน, gitleaks 0 (ไม่รวม node_modules/.next/.env.local)
- dev ยังแยกจาก Cursor CLI ที่ 0.0.0.0:3100
- ภาพทับไฟล์เดิม: `C:\Users\sgweerasak\grokbot-shots\boardora\build\board-editor-*.png`, `doc-editor-*.png`, `package-review-*.png`
- ยังไม่ commit / ไม่ push

## 2026-12-06 17:59–18:18 น. (เวลาไทย)

### อนุมัติม็อกอัป v2 แล้ว — ลงมือทำหน้าบอร์ด เอกสาร และชุดงานในแอป
- เจ้าของอนุมัติชุดม็อกอัป v2 (t394u) แล้วจึงเขียนหน้าเครื่องมือในแอปให้ใกล้เคียงม็อกอัป
- บอร์ด: แคนวาส Excalidraw เต็มจอ ไม่มีแท็บเวิร์กสเปซ แถบบนบาง ทูลบาร์ลอย แผง Frames/Layers/Reqs มินิแมป ซูม/เลิกทำ เทมเพลตตอนว่าง เมนูคลิกขวา ลิงก์ข้อกำหนด
- เอกสาร: เอดิเตอร์ TipTap เต็มจอ แถบจัดรูปแบบ แผงโครงเรื่อง+ข้อกำหนด บล็อก AC กระโดดไปบอร์ดได้
- ชุดงาน: โต๊ะตรวจ Contents + แฮช, พรีวิว, เกณฑ์รับงาน, Confirm send โชว์เฉพาะผู้มีสิทธิ์ส่ง
- แก้ลูป setState ใน ExcalidrawCanvas (Maximum update depth) จนบอร์ดเปิดใช้ได้
- ทดสอบ: `pnpm typecheck` ผ่าน, `pnpm test` 50/50, `pnpm test:e2e` (Playwright smoke: ล็อกอิน / บอร์ด / เอกสาร / ชุดงาน) ผ่าน
- `next build` ไปที่ `apps/web/.next-prod` ผ่าน (`BOARDORA_DIST_DIR`) ไม่ทับ `.next` ของ dev
- gitleaks detect --no-git (ไม่รวม node_modules, .next, .next-prod, .env.local) = 0
- dev server ย้ายออกจากโปรเซส Cursor CLI แล้ว: node ระบบ ฟัง 0.0.0.0:3100 (wrapper PID 34960, listener 32392)
- ภาพหลังทำ: `C:\Users\sgweerasak\grokbot-shots\boardora\build\board-editor-*.png`, `doc-editor-*.png`, `package-review-*.png` (desktop/tablet/mobile)
- ยังไม่ commit / ไม่ push
- ค้างไว้ที่ไม่บล็อก MVP: ชื่อบอร์ด/เอกสารแก้ได้แค่ในหน้า (ยังไม่มี PUT ชื่อ), ป้ายลิงก์บนแคนวาสประมาณตำแหน่ง, Compare last ยังไม่มี API, คอมเมนต์เป็นที่ว่าง, ฉากเดโมยังเป็นสี่เหลี่ยมเดียวตาม seed, กริดของ Excalidraw เป็นเส้นไม่ใช่จุด

## 2026-12-06 16:20–16:28 น. (เวลาไทย)

### หยุดเขียนหน้าบอร์ด — ออกแบบบอร์ดใหม่เป็นเครื่องมือวาด (หลังคำติชม)
- ไม่แตะโค้ดหน้าบอร์ดในแอป รออนุมัติม็อกอัป v2
- ม็อกอัป: `design/mockups/04-board-v2.html` (ชิ้นที่เลือก + คุณสมบัติ + ป้ายลิงก์ + ไกด์ + คอนเน็กเตอร์), `04-board-v2-empty.html` (เทมเพลต), `04-board-v2-menu.html` (เมนูคลิกขวา), `board-v2.css`
- ข้อเสนอแก้หน้าเอกสารและชุดงานที่ยังเป็นโครงหน้าเว็บ: `05-doc-v2.html`, `11-package-v2.html`, `editor-v2.css`
- อัปเดต `docs/UX-BENCHMARK.md` หมวดแพตเทิร์นที่รับจาก Excalidraw/Miro และจุดที่ Boardora ตั้งใจดีกว่า
- PNG เดสก์ท็อป 1440, แท็บเล็ต 1024, มือถือ 390 ที่ `C:\Users\sgweerasak\grokbot-shots\boardora\design\board-v2\` (สำเนาใน `design/mockups/png/board-v2/`)
- ยังไม่ commit และยังไม่เขียนหน้าบอร์ดในแอปต่อ

## 2026-12-06 16:00–16:10 น. (เวลาไทย)

### เริ่มเขียนโปรแกรมหลังอนุมัติออกแบบ (MVP A–F)
- UX: StatusUI (โหลด/ว่าง/ผิดพลาด), Shell ซ่อน chrome บน `/login` และ `/join`, ล็อกอินแบบแยกคอลัมน์ตามม็อกอัป, บังคับธีมสว่าง (`data-theme="light"`), i18n EN/TH ครบข้อความใหม่
- DB: สคีมา idempotent ผ่าน `ensureMigrated()` + seed บนฐาน `boardora` (dev-postgres) ด้วย `pg`; ไม่สร้างคอนเทนเนอร์ใหม่; อีเมลใช้ `text` + unique `lower(...)`
- Seed: Design team / Client portal / Campaign desk + Idea board + Launch PRD + object_id/ลิงก์
- API `/v1/*` (rewrite จาก `api/v1`): login/logout/me, workspaces, invites, auth, boards, docs, images, refs/incoming, packages, runs
- เซสชัน HttpOnly cookie `boardora_session`; เปลี่ยน client จาก in-memory mock เป็น fetch
- Boards/Docs: autosave + 409 conflict, package CTA, incoming-ref warning ตอนลบชิ้นที่มีลิงก์เข้า
- Context Package + รันจำลอง + หน้าผล (passed / no evidence)
- `allowedDevOrigins`: 127.0.0.1, localhost, 100.93.252.84
- ทดสอบ: `pnpm typecheck` ผ่าน, `pnpm test` 45/45 ผ่าน; smoke login/list/boards/docs/package/run ผ่าน
- Demo login: อีเมล `owner@example.com` รหัสผ่าน `boardora-demo` (เก็บเป็น hash ในฐานเท่านั้น) → `/login/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`
- Dev server รีสตาร์ทแล้วที่ 0.0.0.0:3100 จาก `D:\dev\20-products\boardora\apps\web` (ล้าง `.next` หลังแก้ CSS)
- ยังไม่ commit / ไม่ deploy
- ค้างไว้: harden Excalidraw delete UX ให้ undo ได้โดยไม่ต้อง reload, SSO จริง, ธีมเข้มในแอป, ทดสอบ E2E อัตโนมัติ, รูปผ่าน MinIO

## 2026-12-06 15:20–15:40 น. (เวลาไทย)

### ประเมินและเปิดเดโม (ก่อนล็อกเฟสออกแบบ)
- อ่านเอกสาร R0 สัญญา E1/E2 และโค้ดใน apps/web
- origin: https://github.com/ispanda7/boardora.git บน main commit a1a0345
- typecheck ผ่าน, ทดสอบ 45 จาก 45 ผ่าน
- เปิด next dev ที่ 0.0.0.0:3100 จาก D:\dev\... (พาธ junction ทำให้รอบแรกตอบ 500) PID แม่ 27652 ผู้ฟังพอร์ต 38268 ยังเปิดอยู่
- เพิ่มกฎไฟร์วอลล์ Boardora Web (Tailscale only) TCP 3100 จาก 100.64.0.0/10
- ปรับ next.config.ts ให้ไม่สร้าง AGENTS.md และลบไฟล์ที่ถูกสร้างตอน dev รอบแรก
- เพิ่ม .gitignore ที่รากและในแอป (กัน .env.local)
- สร้างฐานและ role boardora ใน dev-postgres ด้วยสคริปต์กลาง คัดลอกค่าไป apps/web/.env.local (ไม่ commit)
- ลบไฟล์พลาดชื่อ $null ที่ราก

### เปลี่ยนเป็นเฟสออกแบบตามคำสั่งเจ้าของ (หยุดเขียนโค้ดแอป)
- ไม่ย้อนโค้ดที่แก้แล้ว ไม่เขียนแอปต่อจนกว่าจะอนุมัติออกแบบ
- เขียนเอกสาร: FEATURE-SPEC, UX-BENCHMARK, IA-AND-FLOWS, TECH-DESIGN, NFR-AND-TEST-PLAN, OWNER-DECISIONS และอัปเดต PLAN-COMPLETION ให้มีประตูอนุมัติ
- ม็อกอัปนิ่งใน design/mockups/ และภาพ PNG เดสก์ท็อป+มือถือใน design/mockups/png/ กับ C:\Users\sgweerasak\grokbot-shots\boardora\design\
- ยังไม่ commit
