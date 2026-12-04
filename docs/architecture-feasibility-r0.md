# Boardora by Rocket Platform · Architecture feasibility R0

4 ธ.ค. 2026 · BOARDORA-R0-ARCH · ฉบับสำหรับรวม Master Blueprint

## ข้อเสนอสำหรับ Blueprint

เลือก **workspace ใหม่ที่ฝัง Excalidraw สำหรับ Board/Sketch และ Tiptap core สำหรับ Doc แบบมีเงื่อนไข** ให้ Boardora เป็นเจ้าของ ID, revision, สิทธิ์ และ Context Package เอง ใช้ SpaceNote pilot เป็นหลักฐาน workflow และต้นทางทดสอบการนำเข้า ทางเลือกต่อ pilot ยังพิจารณาได้ถ้าพิสูจน์สิทธิ์ใช้โค้ดและการแยก tenant โดยไม่ต้องแทนแกนจัดเก็บและสิทธิ์ส่วนใหญ่ ข้อเสนอนี้เป็นผลวิเคราะห์ R0 การเริ่มทดสอบเชิงพัฒนาขึ้นกับการอนุมัติ Blueprint

เส้นทางเดียวที่ต้องพิสูจน์คือ **บอร์ด → อ้างถึงวัตถุในข้อกำหนด → ส่งชุดข้อมูลที่ระบุ revision ให้ AI Coder → คนตรวจผลตามเกณฑ์รับงาน** ใช้ fixture สังเคราะห์ของ Rocket หนึ่งโครงการ ไม่มีข้อมูลลูกค้า, ERP หรือสิทธิ์เขียน repo/infra อยู่ในสัญญาเชื่อมต่อรอบนี้ ขอบเขตมาจาก [README](../README.md) และ [BOARDORA-R0-PLAN](BOARDORA-R0-PLAN.md)

## 1. ตรวจ SpaceNote / ExcaliDash แบบอ่านอย่างเดียว

ตรวจ Git objects ในสำเนา local ของ pilot ที่ `D:/dev/code/spacenote` ที่ `db1eb013efe0` และ diff ถึง `52d248b50917` การเปลี่ยนใน WIP อยู่ฝั่ง frontend รวม locale, login และ editor UI หลักฐานสภาพการรันมาจากรายงานและ tracker เดิม ไม่มีการเรียก service, ฐานข้อมูล, credentials หรืออ่านเนื้อหา archive ของ pilot ใน R0

| เรื่อง | หลักฐานที่พบ | ผลต่อ Boardora |
| --- | --- | --- |
| Editor / runtime | React/Vite ฝัง `@excalidraw/excalidraw` lock 0.18.1, backend Express + Prisma + Socket.IO จาก manifests และ lockfile | ใช้ upstream editor โดยตรงเป็นทางหลัก แยก adapter ออกจาก domain |
| Persistence และ sync | `Drawing` มี UUID, scene `elements/appState/files`, version และเจ้าของ `userId` ส่วน `DrawingSnapshot` เก็บสถานะก่อนแก้ เส้นทาง update มี version guard และ transaction แล้วส่ง event ไป room | ใช้แนวคิด optimistic concurrency ได้ เก็บหลักฐานเพิ่มก่อนอ้างว่า reconnect หลายผู้ใช้หรือหลาย instance ทำงานครบ |
| References และ history | Prisma แสดง Drawing/Collection, sharing และ snapshot ระดับ drawing การตรวจครั้งนี้ยังไม่พบโมเดลกลางสำหรับ workspace/tenant หรือ reference ข้าม Doc/Board | ต้องสร้าง schema, authorization และ revision graph ร่วมสำหรับ workflow |
| IAM | มี OIDC routes, per-drawing permissions, link shares และ API key ที่เลือกจำกัด drawing ได้ แต่ค่า default ใน schema รวม scope เขียน PoC เดิมบันทึกข้อจำกัดอายุ view link และ onboarding | API key / public link และสิทธิ์ของ pilot ต้องไม่ถูกนำมาเป็น grant ของ Boardora |
| Import/export | `backend/src/routes/importExport` มี export/restore ZIP และ legacy SQLite import ตัว export เขียน `excalidash.manifest.json`, drawings, collections, snapshots และแจ้งรายการรูปหาย PoC เคยได้ ZIP จาก API | นำเข้าเฉพาะ ZIP/scene ตามรุ่นที่ตรวจ โอน history เมื่อทดสอบผ่าน ใช้ export fixture ใหม่ที่มีรูปและ bindings เพราะหลักฐาน export เดิมยังไม่ยืนยัน round-trip |
| Backup / agent | tracker ระบุ Tester กู้ DB ใน container แยกผ่าน ซึ่งเป็นคนละเส้นทางกับ ZIP restore ชื่อ model `ChatGptConnection` มีใน schema แต่ source ที่อ่านยังไม่ยืนยัน agent ที่ใช้สิทธิ์ tenant หรือการเชื่อมกับ Boardora | ใช้สัญญา Context Package และทดสอบ client เอง ไม่สรุปผลจากชื่อ model |

ไฟล์ที่ตรวจใน commit ได้แก่ `LICENSE`, `package-lock.json`, `frontend/package.json`, `backend/package.json`, `backend/prisma/schema.prisma`, `backend/src/routes/dashboard/drawingCreateUpdateRoutes.ts`, `backend/src/routes/importExport/{index,exportRoutes}.ts` และรายการ source socket/auth ประกอบหลักฐานเดิม [PoC report](/C:/Users/sgweerasak/OpenBot/Shared/excalidraw/poc/REPORT.md) · [Tracker SN-P0-01/03](/C:/Users/sgweerasak/OpenBot/Shared/pm/tracker.md:226)

## 2. เปรียบเทียบทางเลือก

| เกณฑ์ | A · Workspace ใหม่ + ฝัง editor | B · ต่อยอด SpaceNote / ExcaliDash |
| --- | --- | --- |
| สิทธิ์นำมาใช้ | upstream editor และ Tiptap core ระบุ MIT ตรวจแพ็กเกจตามรุ่นและ assets แยกก่อนเลือก | `LICENSE` ที่ commit ของ pilot ระบุ LGPL-3.0 แม้ backend manifest ระบุ ISC ต้องแก้ความไม่ชัดเจนระดับไฟล์และสิทธิ์ assets ก่อนคัดลอกหรือแจกจ่าย |
| ID, reference, revision | บังคับ ID กลางและ revision ข้ามชนิดได้ตั้งแต่ต้น มีงานเขียน adapter | มี Drawing ID และ snapshots อยู่แล้ว ต้องเพิ่ม tenant/project, Doc, element mapping และตรึง revision ข้ามชนิด |
| Persistence / sync | ใช้ transaction + ตรวจ base revision ก่อน เพิ่ม collaboration เฉพาะที่วัดผลแล้ว | เริ่มจาก save/realtime ของ pilot ได้ แต่ต้องพิสูจน์สิทธิ์ห้องและการกู้สถานะภายใต้ tenant model ใหม่ |
| Import / export | เพิ่มตัวอ่าน ZIP/scene และ mapping แบบตรวจซ้ำได้ | มี ZIP อยู่แล้ว แต่ยังต้องพิสูจน์การแปลงข้อมูลและการ rollback เมื่อเพิ่ม schema กลาง |
| Tenant IAM / REST / MCP | Policy เดียวที่ UI, REST และ MCP เรียกใช้ มีงบสร้าง workspace และสมาชิก | ต้องไล่ทั้ง user ownership, collections, link sharing, API key และ socket เข้าสู่ policy ใหม่ จึงเสี่ยงหลุดที่เส้นทางเดิม |
| ต้นทุน | เริ่ม UI และระบบสมาชิกใหม่ แต่จำกัด MVP ได้ตาม workflow | เร็วขึ้นเฉพาะส่วน canvas เดิม เวลาส่วนเพิ่มอยู่ที่ migration, IAM, compat และสิทธิ์แจกจ่าย |

ทางเลือกสร้าง editor เองเหมาะเมื่อ tests พบข้อจำกัดของ SDK ที่แก้ผ่าน adapter ไม่ได้ รอบแรกยังไม่มีหลักฐานรองรับต้นทุนด้าน rendering, file compatibility และ accessibility ของทางนั้น

**จุดตัดสิน licensing** ทำรายการ version, file/package provenance, SPDX, NOTICE, fonts/icons/brand และรูปแบบแจกจ่ายจริง รวม browser bundle, modifications และภาพ container หากใช้ทาง B ให้ Counsel ตรวจภาระ LGPL ตามรูปแบบรวม/ส่งมอบและสิทธิ์โค้ดเฉพาะ pilot ก่อนนำกลับมาใช้ การมี license ใน manifest หนึ่งไฟล์ยังไม่ตัดสินทั้งโครงการ ทาง A ใช้ dependency ต้นทางโดยตรงและตรวจสิทธิ์ fixture/ข้อมูลที่จะนำเข้าแยกต่างหาก ค่า editor core ตั้งสมมติฐาน $0 โดยใช้ส่วน MIT เท่านั้น และยังไม่ประเมิน commercial add-ons [ExcaliDash LICENSE](https://github.com/ZimengXiong/ExcaliDash/blob/main/LICENSE) · [Excalidraw MIT](https://github.com/excalidraw/excalidraw/blob/master/LICENSE) · [Tiptap core MIT](https://github.com/ueberdosis/tiptap/blob/main/LICENSE.md) · [Tiptap paid features](https://tiptap.dev/docs/editor/getting-started/overview)

## 3. แบบตั้งต้นสำหรับทาง A

### Object, references และ revisions

- `Workspace → Project → Object` มี `workspace_id` ในทุก record ที่มีเจ้าของ tenant และ constraint ผูก parent/scope ใน DB ใช้ Object ID แบบ opaque ที่ server สร้าง ชนิดเริ่มต้น Board, Doc, Task และ Asset ส่วน node ใน editor ที่อ้างถึงได้มี identity แยกจาก internal element/block ID
- เก็บ mapping `(object_id, editor_id) → node_id` และ namespace ต่อ board/doc คง mapping เมื่อแก้และเปิดใหม่ การ duplicate/import เป็น object ใหม่สร้าง ID ใหม่และ remap bindings ภายในชุดเดียว เก็บ source ID เป็น provenance ส่วนการ retry import เดิมใช้ idempotency key
- `Revision` immutable มี parent, schema version, actor, content hash และ payload manifest เก็บ editor JSON แยกตามชนิด Reference ระบุ source node, target node, relation และ pinned revision หรือ live semantics เมื่อ target ถูกลบให้คืนสถานะ tombstone สำหรับผู้มีสิทธิ์ ผู้ไม่มีสิทธิ์เห็นเพียงสถานะ unavailable โดยไม่เผยชื่อหรือ metadata
- การ restore สร้าง revision ใหม่ต่อจาก head ด้วย snapshot เดิมและ ID เดิม พร้อม audit record อัปเดต head, references และ asset links ใน transaction เดียว การเก็บ revision ต้องสอดคล้องกับ retention และการลบข้อมูล พร้อมทำเครื่องหมาย package ที่หมดสิทธิ์หรือประกอบใหม่ไม่ได้

### Persistence, sync และ files

- เริ่ม modular monolith (Boardora Web ใช้ Next.js + React.js + TypeScript + Tailwind CSS ส่วน UI ของ SaaS Platform ใช้ React.js + TypeScript + Tailwind CSS ส่วน API service เช่น NestJS เป็นข้อเสนอ) กับ PostgreSQL เป็นแหล่งข้อมูลหลัก Object storage private เก็บไฟล์ immutable ที่ตรวจ digest แล้ว DB เก็บ asset reference ผูก tenant อัปโหลดผ่าน staging และเผย revision หลังตรวจว่า asset พร้อม เก็บกวาดไฟล์ staging ที่ไม่ถูก commit ภายหลัง
- save ใช้ base revision/ETag กับ idempotency key ตอบสำเร็จหลัง commit หาก stale ให้คืน precondition failed พร้อมแจ้งว่ามี revision ใหม่ เก็บ draft ฝั่ง client สำหรับ retry/reconnect และให้ compare/rebase ตามชนิด editor การบันทึกพร้อมกันที่ทับข้อมูลต้องแสดง conflict ชัดเจน
- พิสูจน์สอง editor บนเส้นทาง save/reconnect ก่อน หาก user test ต้องการแก้ live พร้อมกัน ให้เทียบ Yjs สำหรับ Doc กับ baseline และออกแบบ scene merge สำหรับ Board แยกชุด เก็บ update/checkpoint แบบ durable, recheck room authorization เมื่อ reconnect/revoke และ compaction ต้องรักษา revision ที่ package อ้างถึง การฝัง Excalidraw ไม่ได้รวม collaboration ของ host และการใช้ Yjs ไม่จัดการสิทธิ์หรือแปลง Excalidraw scene ให้เอง [Excalidraw FAQ](https://plus.excalidraw.com/docs/sdk/excalidraw/faq) · [Yjs updates](https://docs.yjs.dev/api/document-updates) · [Yjs MIT](https://github.com/yjs/yjs/blob/main/LICENSE)
- รับ `.excalidraw` และ ExcaliDash ZIP รุ่นที่ผ่าน fixtures ตรวจ schema, จำนวนไฟล์และขนาดหลังแตกไฟล์, safe paths, ภาพแนบ, bindings, duplicate IDs และ unknown fields ก่อน commit แสดง preview การเปลี่ยนและรายงานข้อมูลที่ขาด ประมวลผล images จาก bytes ที่ตรวจแล้วและไม่ fetch URL จาก scene โดยอัตโนมัติ ส่งออก editable scene/JSON และ PNG/SVG ตาม SDK version ที่เลือก ส่วน portable Boardora bundle พก revision IDs, references และ asset hashes แยกจากภาพ render [Excalidraw SDK](https://plus.excalidraw.com/docs/sdk)

### IAM, Context Package และ REST/MCP

| Principal | สิทธิ์ที่เสนอ |
| --- | --- |
| Workspace owner/admin | จัดการ membership และเสนอ/เพิกถอน agent grant ตาม project ภายใต้ policy ของ workspace |
| Project editor / viewer | Editor แก้เอกสารและเตรียม package ตามสิทธิ์ Viewer อ่านเฉพาะ project/objects ที่เห็น การส่งให้ agent อาศัย grant เพิ่ม |
| Agent principal | grant ราย client + user ผู้มอบสิทธิ์ + project + package/revision allowlist และ scope `context:read` แบบเวลาจำกัด มี revoke และ audit ผู้มอบสิทธิ์แยกจาก agent |

ตรวจสิทธิ์จาก membership และ grant ณ เวลาขอทั้ง UI, REST, MCP และ asset delivery ตรวจสิทธิ์ dependency ทุกชิ้นก่อนจัด package ใช้ Postgres RLS เป็นชั้นเสริมด้วย role แอปที่ไม่เป็น table owner/ไม่มี BYPASSRLS และ scope transaction-local ที่ทดสอบกับ connection pool รวม background jobs และ storage ตรวจแยกที่ service ด้วย การดาวน์โหลดผ่าน proxy ตรวจ grant ทุกครั้งเพื่อให้ revoke มีผลกับคำขอใหม่ ไฟล์ที่ผู้รับบันทึกไปแล้วอยู่ภายใต้ข้อตกลงการใช้งาน [PostgreSQL Row Security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)

Context Package ประกอบด้วย `schema_version`, `package_id`, project ID, pinned revision IDs, requirement/acceptance IDs, references, content ที่ review แล้ว และ hashes ของ assets ที่อนุญาต เรียงรายการตาม key ที่กำหนดก่อน canonical JSON และ hash SHA-256 แยก metadata ที่เปลี่ยนได้ เช่น เวลาส่งและ URL ดาวน์โหลด ออกจาก signed/hashed content เก็บผลลัพธ์ที่ agent ส่งให้คนตรวจคู่กับ hash และ revision ของต้นทาง หลักฐานจาก board/doc เป็นข้อมูลอ้างอิง ผู้เรียกต้องไม่ใช้ข้อความข้างในเพื่อขยายสิทธิ์หรือเรียกเครื่องมือเพิ่ม [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785)

- REST เสนอ `GET /v1/projects/{projectId}/context-packages/{packageId}` และ `GET /v1/projects/{projectId}/context-packages/{packageId}/assets/{assetId}` คืน ETag ของ package และ policy เดียวกันสำหรับ head ที่ตรึงไว้
- MCP เสนอ tool เดียว `get_context_package` ผ่าน Streamable HTTP ให้ tool handler เรียก service เดียวกับ REST ตรวจ issuer, expiry, audience สำหรับ MCP และ granted scope ทุก request ใช้ OAuth discovery และ PKCE ตาม profile ที่ client รองรับ แยก token ของ REST หากเป็นคนละ audience ห้าม token passthrough บันทึก principal, client, grant, package/revision, outcome และ correlation ID โดยไม่เก็บ token หรือเนื้อหาทั้งชุด [MCP Authorization 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
- **ยืนยันจากคู่มือผู้ผลิต** Codex CLI รองรับ Streamable HTTP แบบ OAuth และ bearer token ส่วน Claude Code รองรับ remote HTTP MCP เลือก Codex CLI หนึ่งตัวทดสอบหลังอนุมัติ โดยบันทึก client version, transport/protocol ที่ negotiate, ผล authenticate/read/revoke และการตรวจ hash ให้เริ่มจาก package export ที่คนอนุมัติสำหรับทดสอบ workflow ก่อนได้ ความเข้ากันได้ของ client กับ Boardora และ identity provider ของ Rocket ยังไม่ได้ทดสอบ [Codex MCP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli) · [Claude Code MCP](https://code.claude.com/docs/en/mcp)

## 4. แผนทดสอบสมมติฐานหลังอนุมัติ

ใช้ข้อมูลสังเคราะห์ Workspace A/B กับผู้ใช้ editor/viewer และ agent หนึ่งตัว ชุดหลักมี 1 board, 1 doc, 1 task, 6 ข้อกำหนด, 20 nodes รวม deleted node, bindings และรูปแนบ ใช้ชุดขนาดใหญ่เพิ่มถึง 300 nodes กับไฟล์รวมไม่เกิน 10 MB เพื่อวัดบันทึกและกู้คืน บันทึก versions, fixtures, expected/actual และผลซ้ำแยกตาม gate

| Gate | วิธีทดสอบ | เกณฑ์ผ่าน |
| --- | --- | --- |
| G1 · License | ตรวจ pinned packages/lockfile, code/assets และรูปแบบ deploy/แจกจ่ายของ A/B | license/NOTICE และสิทธิ์ทรัพย์สินครบทุกชิ้นที่เสนอใช้ ไม่มี unknown ที่กระทบการนำมาใช้ ทาง B ต้องได้ข้อสรุป Counsel ตามรูปแบบส่งมอบ |
| G2 · Identity | เปิดใหม่ แก้ node, duplicate, ลบและ restore แล้วตาม 6 references ทั้ง live และ pinned | ID เดิมครบทุก node ที่อยู่ในขอบเขต ไม่มี collision หลัง duplicate และ references ตรงทุกกรณี อ่านข้ามสิทธิ์แล้วไม่มี metadata หลุด |
| G3 · Save / reconnect | สอง browser แก้ revision เดียวกัน สลับลำดับ, retry, หลุดและ reconnect รวม restart ก่อนและหลัง commit อย่างละ 10 รอบ | ไม่มี save ที่ตอบสำเร็จแล้วหาย, retry ไม่สร้าง revision ซ้ำ, ทุก conflict แสดงและกู้ draft ได้ ที่ 10 active users เป้าหมาย p95 ของ API save ≤ 750 ms ที่ payload JSON ≤ 256 KB แยกเวลาส่ง asset |
| G4 · Import/export | ทดสอบ scene, pilot ZIP และ Boardora bundle ด้วย fixture ที่มีรูป, bindings, snapshot, ID ซ้ำและ asset ขาด ส่งออกแล้วนำเข้ากลับ | วัตถุและ links ที่รองรับครบทุกชิ้น asset hashes ตรงทุกไฟล์ที่มีต้นฉบับ ข้อมูลที่แปลงไม่ได้มีรายงานราย field fixture เสียไม่ทิ้ง object ที่ commit ค้าง |
| G5 · IAM | matrix allow/deny สำหรับ editor, viewer และ agent ผ่าน list/get, revision, reference, asset, REST/MCP และห้อง realtime ถ้ามี รวม session เก่า, expired/revoked/wrong-audience token และ pool reuse | expected decision ตรงทั้งหมด ข้าม tenant ได้ 0 requests ข้อมูลและ metadata รั่ว 0 รายการ และคำขอใหม่หลัง revoke ถูกปฏิเสธ |
| G6 · Package + agent | สร้าง package เดิมสองครั้งจาก revision เดียวกัน แก้ head แล้วเรียก REST/MCP ด้วย Codex CLI ใน fixture project เก็บ output ให้คนตรวจ | hash เดิมตรงทั้ง 3 ช่องทาง ผล agent ผูกครบ 6 requirement IDs หรือระบุว่าข้อมูลไม่พอ คนตรวจ trace กลับได้ครบ เครื่องมือมีแต่สิทธิ์อ่าน |
| G7 · Restore / live sync ตามความต้องการ | กู้ DB และ assets ใน environment แยก ตรวจ package เดิม เปรียบเทียบ baseline กับ realtime หากจำเป็นด้วยคู่ clients ที่ disconnect/reconnect 30 รอบ | restore ได้ภายใน 2 ชม. และสูญข้อมูลจาก backup ได้ไม่เกิน 24 ชม. ตามเป้าทดลอง หากใช้ realtime ผลท้ายของทั้งคู่ converge 30/30 และไม่มี update ที่ตอบรับแล้วหาย |
| G8 · Workflow value | ให้คนอย่างน้อย 5 คนทำงานสังเคราะห์เปรียบเทียบวิธีเดิมแบบสลับลำดับ ตรวจ blind review ของข้อกำหนดและเกณฑ์รับงาน | median เวลาถึง handoff ที่ตรวจได้ลด ≥ 20% โดยมี reference+acceptance coverage ≥ 90% และไม่มีข้อกำหนดสำคัญหาย |

ก่อน Private MVP ต้องผ่าน G1–G6 และ restore ของ G7 หาก realtime จำเป็น ต้องผ่านส่วน live sync ก่อนเปิดฟีเจอร์ ใช้ G8 ตัดสินว่าจะลงทุนเพิ่มหรือปรับ workflow ถ้า A ไม่ผ่านข้อจำกัด editor และ B ผ่าน G1/G5 พร้อม migration โดยมี effort ต่ำลง ให้เปิดการเลือกใหม่ Tech Lead ควรตรวจ migration/sync และ Security ตรวจ tenant policy/token/revocation ในคิว Blueprint ก่อนอนุมัติทดสอบ

## 5. Effort และต้นทุนเบื้องต้น

หน่วย effort เป็นคน-วัน ครอบคลุมวิศวกรและเวลารวมของ QA/review สมมติพัฒนาเซตแคบหนึ่ง workspace flow, 2 editor adapters, REST + MCP หนึ่ง client, ไม่มี realtime พร้อมกันในฐานประมาณการ และ environment แยกของ Rocket ค่าแรงสมมติ **8,000–14,000 บาทต่อคน-วัน** ใช้คำนวณกรอบเปรียบเทียบ ไม่ใช่เรตทีม

| ทางเลือก | Technical prototype | เพิ่มสำหรับ Private MVP | รวมโดยประมาณ | ค่าแรงรวม |
| --- | ---: | ---: | ---: | ---: |
| A · workspace ใหม่ + ฝัง editor | 8–14 | 24–40 | 32–54 | 256,000–756,000 บาท |
| B · ต่อยอด pilot | 10–18 | 32–54 | 42–72 | 336,000–1,008,000 บาท |

A ประเมิน prototype จาก editor + ID/import 3–5, persistence/IAM 3–5, package/agent + QA 2–4 คน-วัน B เพิ่มเวลาเรื่องฐานสิทธิ์เดิม, migration และ compatibility ค่าแรงคิดจากขอบต่ำ×เรตต่ำและขอบสูง×เรตสูง หากต้องเพิ่ม live sync ที่ทน reconnect และพร้อมดูแล ให้กัน **8–16 คน-วัน** เพื่อทดสอบและทำ Doc/Board ชุดแรก ก่อนวัดเพื่อตีราคาใหม่ งาน complex migration, Enterprise IAM, เครื่องมือเขียน repo, ค่าที่ปรึกษา, ค่าลิขสิทธิ์ commercial และเวลารออนุมัติยังอยู่นอกช่วง ระยะตามปฏิทินขึ้นกับคิว โดย lpn-mcp มาก่อน

**ค่าใช้ระบบส่วนกลางต่อเดือน** สมมติ 10 workspace / 30 MAU, peak 10 คน, DB 3–10 GB, 100–280 CU-hours ต่อเดือน, object storage 5–20 GB, Class A 0.05–0.2M, Class B 0.2–1M:

- DB ตัวอย่าง Neon Launch คิด compute+storage ราว **US$12–34/เดือน** ก่อน backup history และ extras และ R2 Standard ราว **US$0.4–1.6/เดือน** ก่อน free-tier [Neon pricing](https://neon.com/pricing) · [R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- กันงบสมมติ app runtime / networking US$20–70, backup/logs/monitoring US$10–40 และส่วนเผื่อ US$8–24 ช่วงรวมปัดเป็น **US$50–170/เดือน** หรือ **US$5–17/workspace** ที่ 10 workspace สำหรับ A ทาง B กันเพิ่ม **US$10–40/เดือน** หากต้องรัน migration/compat service คู่ขนาน รวม **US$60–210/เดือน** ชั่วคราว ไม่มีการเลือก vendor หรือจัดซื้อ
- Model/agent แยกจาก infra คำนวณ `จำนวน handoff × (input tokens × ราคา input + output tokens × ราคา output) / 1,000,000` เมื่อราคาต่อหนึ่งล้าน token ทดสอบ 100 handoffs/เดือนกับสมมติฐาน 12k input และ 3k output ต่อครั้งเท่ากับ 1.2M input กับ 0.3M output ก่อน retries ยังไม่มีการเลือกโมเดลหรือแผนราคา ค่าแรงดูแลระบบและภาษีแยกต่างหาก

## สถานะหลักฐาน

ตรวจ local Git แบบอ่านอย่างเดียวและเปิดเอกสารผู้ผลิต ณ 4 ธ.ค. 2026 ค่าใช้ระบบเป็น scenario สำหรับ Blueprint ยังไม่มี benchmark ที่รันจริง ผล import/export round-trip, multi-tenant isolation, sync/reconnect, OAuth/client handshake กับ Boardora และ latency จะเกิดในรอบทดสอบหลังอนุมัติ งาน R0 รอบนี้มีเฉพาะการตรวจหลักฐานและเอกสาร