# Boardora · รายการที่ต้องการคำตัดสินจากเจ้าของ

ร่าง 6 ธันวาคม 2026 (เวลาไทย) · ขอให้เลือกก่อนลงมือเขียนโปรแกรม แต่ละข้อมีทางเลือกและคำแนะนำ หากไม่ตอบเป็นรายข้อ แนะนำให้ยึดคอลัมน์ «แนะนำ»

## D1 ขอบเขต MVP

| ทางเลือก | สาระ |
|---|---|
| A เส้นทางหลักเท่านั้น | เข้าสู่ระบบแบบแยกคอลัมน์, workspace และสิทธิ์, บอร์ด+เอกสาร+ลิงก์วัตถุ, ตัวอย่างใน w-demo, Context Package, ส่งและดูผลกับ agent จำลอง, ฐาน boardora บน dev-db, UX ตามม็อกอัปและ T1–T7 |
| B เพิ่ม realtime และลิงก์แชร์สาธารณะในรอบแรก | ทำ Yjs, presence, และสิทธิ์รายบอร์ดพร้อมกันกับเส้นทางหลัก |
| C ทำตามวิสัยทัศน์ใน README ทั้งชุด | รวม agent gateway, GitOps, Studio, หลายคลาวด์ ซึ่งเป็นงานหลายสิบคน-วัน |

**แนะนำ: A** เพราะเป็นสิ่งที่ Master Blueprint ตั้งไว้ให้พิสูจน์ และเป็นจุดที่ต้องชนะ Notion/Miro/Excalidraw ตาม `UX-BENCHMARK.md` ทาง B และ C ทำให้เดโมเส้นทางหลักช้าลงโดยยังไม่ได้คำตอบว่าชุดงานตามเวอร์ชันมีค่าหรือไม่

## D2 กลุ่มผู้ใช้หลัก

| ทางเลือก | สาระ |
|---|---|
| A ทีมผลิตภัณฑ์และวิศวกรรมของสตาร์ทอัพถึงองค์กรขนาดกลาง | คนที่ทำงานข้ามบอร์ด เอกสาร และ AI Coder อยู่แล้ว คุณภาพหน้าจอระดับองค์กร ยังไม่ล็อกเฉพาะลูกค้าองค์กรใหญ่ |
| B เฉพาะทีมองค์กรใหญ่ (จัดซื้อยาว, SSO/SCIM, การปฏิบัติตามกฎครบในรอบแรก) | ต้องขยายสิทธิ์ การตรวจและการบริหารก่อนมีเดโมคุณค่า |
| C ผู้ใช้ทั่วไปหรือทีมที่ไม่เขียนซอฟต์แวร์ | ต้องแข่งกับ Miro/Notion ในงานกว้าง และจุดส่งงานให้ AI Coder อ่อนลง |

**แนะนำ: A** สอดคล้องเอกสาร R0 และกลุ่มทดลองที่เสนอไว้แล้ว (ทีมเล็กที่ส่งงานให้คนหรือ AI ต่อ) ทำ UX ให้แข็งแรงระดับองค์กร แต่ยังไม่ขยายขอบเขตไป SCIM หรือกระบวนการจัดซื้อใน MVP ข้อ B เป็นตลาดถัดไปเมื่อเส้นทางหลักพิสูจน์แล้ว

## D3 โมเดลรายได้

| ทางเลือก | สาระ |
|---|---|
| A รายเดือนต่อที่นั่ง หลังทดลองใช้ | คาดได้ ขายง่ายกับทีม ช่วงทดลองเก็บหลักฐานการใช้งาน |
| B รายเดือนต่อ workspace + ที่นั่งผู้ส่งงาน | ถูกกับบทบาท sender อาจสับสนตอนคิดเงิน |
| C ใช้ฟรีแล้วคิดเงินตามจำนวนครั้งที่ส่ง package / ใช้โมเดล | สอดคล้องคุณค่าหลัก แต่รายได้ผันตามการใช้งาน ต้นทุนโมเดลต้องคุม |
| D ยังไม่ล็อกราคา เก็บเหตุการณ์การใช้งานในต้นแบบก่อน | ไม่บล็อกการสร้างต้นแบบ |

**แนะนำ: D ในช่วงต้นแบบ และออกแบบระบบให้รองรับ A เป็นค่าเริ่ม** พร้อมนับจำนวน package ที่ส่ง (เผื่อ C เป็นส่วนเสริมในอนาคต) ยังไม่พิมพ์ราคาหรือแพ็กเกจสู่ภายนอกจนกว่าจะมีผลทดลองกับทีมเป้าหมาย ตาม Blueprint ที่ให้วัดคุณค่าก่อนลงทุน Private MVP

## D4 แบรนด์และโลโก้

| ทางเลือก | สาระ |
|---|---|
| A คงของที่ล็อกไว้แล้ว | ชื่อ Boardora by Rocket Platform, เครื่องหมาย B Connector, โทเคน `--sn-*`, คำคุณค่า «จากบอร์ดไอเดียสู่งานที่พร้อมพัฒนา» / «From idea board to build-ready work.» ธีมสว่างเป็นค่าเริ่มของ SaaS |
| B เปิดรอบตั้งชื่อหรือโลโก้ใหม่ก่อนเขียนโค้ด | เลื่อนเดโม และชนกับงานที่ Brand ล็อกวันที่ 4 ธันวาคม 2026 |
| C ใช้โทนเว็บเข้มเป็นค่าเริ่มของแอป | ใกล้เว็บไซต์แม่ แต่คู่มือแบรนด์ระบุให้ SaaS เป็นสว่างเป็นหลัก มีธีมเข้มเป็นทางเลือก |

**แนะนำ: A และ C บางส่วน** คือคงชื่อ เครื่องหมาย และคำคุณค่าตาม A หน้าเข้าสู่ระบบฝั่งแบรนด์ใช้พื้นเข้มไล่ฟ้าน้ำแข็งตามตระกูลเว็บแม่ ส่วนในแอปหลังเข้าสู่ระบบใช้ธีมสว่างเป็นค่าเริ่มตามคู่มือ หากจะเปลี่ยนชื่อหรือเครื่องหมาย ควรบอกก่อนอนุมัติม็อกอัป

## D5 เป้าหมายการติดตั้งในอนาคต

ยังไม่ deploy ในรอบนี้ ขอแค่ทิศทางเพื่อไม่ให้เลือกเทคโนโลยีที่ตัดทาง

| ทางเลือก | สาระ |
|---|---|
| A คอนเทนเนอร์บนคลัสเตอร์ที่ทีมใช้พัฒนาอยู่แล้ว (แนว k3d แล้วสู่คลาวด์/Kubernetes) | สอดคล้องเครื่องพัฒนาที่มีฐานกลาง dev-db อยู่แล้ว |
| B แพลตฟอร์มเอดจ์เป็นที่โฮสต์หลัก (เช่น Workers + Hyperdrive) | ต้องย้ายสมมติฐานเรื่อง Yjs เว็บซ็อกเก็ตและงานพื้นหลัง |
| C ติดตั้งในเครือข่ายลูกค้าเป็นหลัก | มีผลต่อไลเซนส์ SSO และการอัปเดต ยังเร็วเกินไปก่อนมีลูกค้า |

**แนะนำ: A** ออกแบบให้แอปและ API รันเป็นคอนเทนเนอร์ คุยกับ Postgres ที่จัดการแยก (ตอนพัฒนาคือ dev-db) เก็บรูปในอ็อบเจ็กต์สตอเรจได้ในรอบถัดไป (MinIO ใน dev-db มีอยู่แล้ว) ไม่ล็อกคลาวด์รายใดในเอกสารภายนอก และยังไม่ deploy จนกว่าจะมีคำสั่งอนุมัติต่างหาก

## สิ่งที่ขอให้ตอบกลับ

อย่างน้อยยืนยัน D1–D5 (ยอมรับคำแนะนำหรือเลือกทางอื่น) และอนุมัติชุดเอกสารใน `docs/design-phase/` พร้อมม็อกอัปใน `design/mockups/` จึงจะเริ่มเขียนโปรแกรมตาม `docs/PLAN-COMPLETION.md`

## Post-MVP owner decisions

Draft 6 Dec 2026 (Asia/Bangkok). Updated 7 Dec 2026 after M1–M5 shipped on `feat/full-v1` (uncommitted). Recommendations only unless noted as already implemented.

| Topic | Status | Recommendation |
|---|---|---|
| Real SSO | **Done in dev (M2)** | Keep Keycloak realm `boardora` for local. For production pick one IdP (Okta / Entra / Google Workspace / customer Keycloak); keep email+password as break-glass until `sso_required` is on. |
| Realtime collaboration (Yjs) | **Done early (M3)** | Keep Hocuspocus on a dedicated process (`:3101`). Scale with sticky sessions or a shared Redis pub/sub before multi-replica; do not fold the WS server into serverless. |
| History / export / import / FTS / theme / PAT | **Done (M4)** | Keep revision stores as `board_versions` / `doc_versions`. PAT stays GET-only for board/doc/package until a paid API tier needs write scopes. |
| Deploy target / hosting | Open | Container on the team’s existing k3d → cloud Kubernetes path (aligns with D5-A). Keep Postgres managed separately (dev-db today). Avoid locking an edge-only host. |
| Production object storage + backups | Open | S3 or Cloudflare R2 for images (MinIO bucket `boardora` already used in dev). Nightly DB dumps + object-versioning or cross-bucket replication; retain ≥30 days. |
| Email provider for invites / notifications | Open | Pick one transactional provider (Resend, Postmark, or SES). Start with invite + “package sent” + password-reset mail; keep Mailpit for local. |
| CSP enforcing | Open | Stay on Report-Only until a week of clean `/api/v1/csp-report` in staging. Then enforce with Excalidraw/TipTap/font CDN allowlists already in `next.config.ts`. |
| Workspace sub-projects (F-WS-4) | Open | Defer. Ship flat workspace + roles first; add sub-projects only if enterprise trials ask for them. |
| MCP / repo-write agent gateway | Open | Out of scope for full-v1. Revisit after paid interest; keep PAT REST as the narrow automation surface. |
| Paid services / pricing | Open | Defer pricing UI. Instrument seat + package-send events now so later billing can choose per-seat (recommended default) or package metered add-on. |
| Dark theme polish | Open | Light remains default. Sweep hard-coded `#fff` tool chrome (board/doc status cards) on the next UX pass; do not block release. |
| Multi-replica collab + restore UX | Open | After restore, force connected peers to reload (banner or SSE). Document that collab peers can hold stale Yjs until reload. |

## Remaining decisions — ask owner when ready

1. **Production IdP** — Okta vs Entra vs Google vs self-hosted Keycloak (affects redirect URI ops and SCIM later).
2. **First paid plan shape** — per-seat monthly (recommended) vs workspace+sender vs package metered.
3. **When to enforce CSP** — after staging report noise is near zero (recommended) vs leave Report-Only through first external pilot.
4. **Commit / PR of `feat/full-v1`** — owner must explicitly approve commit+push (agents must not commit unless asked).
