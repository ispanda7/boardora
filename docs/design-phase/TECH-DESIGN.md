# Boardora · ออกแบบเทคนิค (เฟสออกแบบ)

ร่างสำหรับอนุมัติ 6 ธันวาคม 2026 (เวลาไทย) · ยังไม่ลงมือเขียนโปรแกรมและยังไม่ย้ายสคีมาลงฐานจนกว่าจะได้รับอนุมัติ

อ้างอิง `FEATURE-SPEC.md`, `IA-AND-FLOWS.md`, `docs/api-contract-e1.md`, `docs/api-contract-e2.md`

## 1. สถาปัตยกรรมที่แนะนำ

แอปเดียวใน `apps/web` (Next.js + React + TypeScript + Tailwind) เป็นทั้งหน้าจอ SaaS และ API ในรอบต้นแบบ คุยกับ PostgreSQL ของฐานกลาง **dev-db** คอนเทนเนอร์ `dev-postgres` ที่ `127.0.0.1:5432` ฐานและ role ชื่อ `boardora` สร้างแล้วด้วยสคริปต์กลาง ห้ามสร้างคอนเทนเนอร์ฐานข้อมูลแยก

```text
เบราว์เซอร์  →  Next.js (หน้าจอ + Route Handlers /v1)  →  PostgreSQL boardora (dev-postgres)
                                              ↘  ไฟล์รูปในดิสก์หรือ MinIO ของ dev-db (ถัดไป)
```

จากเครื่อง Windows ใช้ `localhost:5432` ถ้ามีบริการในเครือข่าย Docker `dev-db` ให้ใช้โฮสต์ `dev-postgres` ค่าเชื่อมต่อเก็บใน `apps/web/.env.local` ห้าม commit Redis ที่ `127.0.0.1:6379` ยังไม่บังคับใน MVP (ใช้ได้ตอนมีคิวรัน agent หรือเซสชัน realtime)

เมื่อเส้นทางหลักนิ่งแล้ว ค่อยแยก API เป็นบริการต่างหากได้ โดยสัญญา `/v1` ไม่เปลี่ยน ข้อเสนอใน Blueprint (API แบบโมดูล + PostgreSQL) ยังคงทิศทางระยะยาว แต่ไม่ควรแยกบริการในสัปดาห์แรก

โฟลเดอร์ `src/` ที่รากโปรเจกต์ปัจจุบันว่าง ให้คงแพ็กเกจแอปที่ `apps/web` เป็นต้นทางเดียวใน MVP

## 2. โมเดลข้อมูลและสคีมา (ฐาน boardora บน dev-db)

หลักการ: Workspace → (Board | Doc | Package | Run) สมาชิกและสิทธิ์แยกจากเนื้อหา ทุกอ็อบเจ็กต์มีรหัสคงที่ เนื้อหา editor เก็บเป็น JSON พร้อม `revision` และแถว snapshot

ร่างสคีมา (ยังไม่รัน)

```sql
-- users และ sessions
CREATE TABLE users (
  id            uuid PRIMARY KEY,
  email         citext NOT NULL UNIQUE,
  password_hash text,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions (
  id            uuid PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES users (id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL
);

CREATE TABLE workspaces (
  id         uuid PRIMARY KEY,
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES users (id)
);
CREATE UNIQUE INDEX workspaces_owner_name ON workspaces (created_by, lower(name));

CREATE TABLE memberships (
  workspace_id uuid NOT NULL REFERENCES workspaces (id),
  user_id      uuid NOT NULL REFERENCES users (id),
  role         text NOT NULL CHECK (role IN ('owner','editor','viewer','sender','agent')),
  joined_at    timestamptz,
  PRIMARY KEY (workspace_id, user_id)
);

CREATE TABLE invites (
  token_hash   bytea PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces (id),
  email        citext NOT NULL,
  role         text NOT NULL CHECK (role IN ('editor','viewer','sender','agent')),
  invited_by   uuid NOT NULL REFERENCES users (id),
  expires_at   timestamptz NOT NULL,
  accepted_at  timestamptz
);

CREATE TABLE auth_methods (
  workspace_id     uuid NOT NULL REFERENCES workspaces (id),
  method           text NOT NULL CHECK (method IN ('google','github','microsoft','ldap','saml','email')),
  client_id        text,
  secret_encrypted bytea,
  tested           boolean NOT NULL DEFAULT false,
  enabled          boolean NOT NULL DEFAULT false,
  PRIMARY KEY (workspace_id, method)
);
CREATE TABLE workspace_auth (
  workspace_id uuid PRIMARY KEY REFERENCES workspaces (id),
  sso_required boolean NOT NULL DEFAULT false
);

CREATE TABLE boards (
  id           uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces (id),
  name         text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  description  text NOT NULL DEFAULT '',
  scene        jsonb NOT NULL,
  revision     integer NOT NULL DEFAULT 0,
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE board_versions (
  id       uuid PRIMARY KEY,
  board_id uuid NOT NULL REFERENCES boards (id),
  revision integer NOT NULL,
  scene    jsonb NOT NULL,
  editor   uuid NOT NULL REFERENCES users (id),
  kind     text NOT NULL CHECK (kind IN ('auto','manual')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE docs (
  id           uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces (id),
  title        text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  content      jsonb NOT NULL,
  revision     integer NOT NULL DEFAULT 0,
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE doc_versions (
  id       uuid PRIMARY KEY,
  doc_id   uuid NOT NULL REFERENCES docs (id),
  revision integer NOT NULL,
  content  jsonb NOT NULL,
  editor   uuid NOT NULL REFERENCES users (id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE images (
  id            uuid PRIMARY KEY,
  workspace_id  uuid NOT NULL REFERENCES workspaces (id),
  content_type  text NOT NULL,
  byte_size     integer NOT NULL,
  storage_key   text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ทำดัชนีลิงก์เพื่อเตือนก่อนลบและ resolve เร็ว แหล่งความจริงยังอยู่ใน scene/content
CREATE TABLE object_refs (
  workspace_id  uuid NOT NULL REFERENCES workspaces (id),
  object_id     uuid NOT NULL,
  kind          text NOT NULL CHECK (kind IN ('board','doc')),
  container_id  uuid NOT NULL,
  label         text,
  PRIMARY KEY (workspace_id, object_id)
);
CREATE TABLE object_links (
  workspace_id uuid NOT NULL REFERENCES workspaces (id),
  from_object  uuid NOT NULL,
  to_object    uuid NOT NULL,
  PRIMARY KEY (workspace_id, from_object, to_object)
);

CREATE TABLE context_packages (
  id            uuid PRIMARY KEY,
  workspace_id  uuid NOT NULL REFERENCES workspaces (id),
  manifest      jsonb NOT NULL,
  content_hash  text NOT NULL,
  created_by    uuid NOT NULL REFERENCES users (id),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE runs (
  id           uuid PRIMARY KEY,
  package_id   uuid NOT NULL REFERENCES context_packages (id),
  workspace_id uuid NOT NULL REFERENCES workspaces (id),
  status       text NOT NULL CHECK (status IN ('queued','running','succeeded','failed')),
  result       jsonb,
  started_at   timestamptz,
  finished_at  timestamptz
);

CREATE TABLE audit_events (
  id           uuid PRIMARY KEY,
  workspace_id uuid REFERENCES workspaces (id),
  actor_id     uuid,
  action       text NOT NULL,
  target       text,
  at           timestamptz NOT NULL DEFAULT now(),
  detail       jsonb
);
```

กติกา object_id ตามสัญญา E2: ฝั่งเซิร์ฟเวอร์ปฏิเสธรหัสซ้ำในบอร์ดเดียวกัน และคงรหัสข้ามการบันทึก รูปไม่รับ SVG ตรวจชนิดจากเนื้อไฟล์ ไม่ใช้แค่นามสกุล

## 3. สัญญา API (ต่อจาก E1 / E2)

คงตารางใน `docs/api-contract-e1.md` และ `docs/api-contract-e2.md` เป็นแหล่งของ workspace, สิทธิ์, บอร์ด, เอกสาร, รูป และ refs เพิ่มเฉพาะที่เส้นทางหลักยังไม่มี

| เรียก | วิธีและเส้นทาง | หมายเหตุ |
|---|---|---|
| ลิงก์เข้า | GET /v1/workspaces/:id/refs/incoming?object_id= | รายการแหล่งที่ชี้มา ใช้เตือนก่อนลบ |
| สร้าง package | POST /v1/workspaces/:id/packages `{items[{type,id,revision}], criteria[]}` | คืน manifest + hash ถ้า revision ที่ขอไม่มีแล้ว 409 `stale` |
| ดู package | GET /v1/packages/:id | ชุดเดิมต้องให้ hash เดิม |
| ส่งงาน | POST /v1/packages/:id/runs | เฉพาะบทบาทที่ส่งได้ ถ้าของที่ตรึงเปลี่ยน 409 `changed` |
| ดูผล | GET /v1/runs/:id | ผลเทียบเกณฑ์รับงาน ถ้าไม่มีหลักฐานต้องระบุชัด |
| เซสชัน | POST /v1/login, POST /v1/logout, GET /v1/me | ไม่รับ «ฉันเป็นใคร» จากตัวเนื้อคำขอหลังมีเซสชัน |

ทุกคำขอใน workspace ต้องตรวจสมาชิกฝั่งเซิร์ฟเวอร์ บันทึกชนกันด้วย `base_revision` แล้วตอบ 409 `conflict` ตามสัญญา E2 ที่เขียนไว้แล้ว ตัวเลือกลิงก์กรองเฉพาะสิ่งที่ผู้ดูอ่านได้

## 4. การทำงานร่วมกันแบบเรียลไทม์

**แนะนำเป็นสองช่วง ไม่เริ่ม Yjs ในวันที่เขียนโค้ดวันแรก**

- **MVP:** บันทึกแบบเปรียบเทียบ revision ตามสัญญาที่มีอยู่แล้ว ชนกันแล้วแจ้งให้รีโหลด ส่งอัตโนมัติไม่เกินครั้งละหนึ่งคำขอใน 2 วินาที มี snapshot ทุก 5 นาทีหรือเมื่อกดบันทึก นี่พอสำหรับทีมเล็กและพิสูจน์รหัสวัตถุกับ package
- **ถัดไป:** ใช้ **Yjs (CRDT)** กับเอกสารและบอร์ด Awareness สำหรับตัวชี้และสถานะ «กำลังดู» ส่งผ่าน WebSocket ที่ยืนยันเซสชันแล้ว บันทึก snapshot ของ Y.Doc ลง PostgreSQL เป็นระยะ ถ้าเชื่อมขาด ให้ต่อด้วย state เดิมได้โดยไม่ทับของที่รวมแล้วใน CRDT
- **ไม่แนะนำ** การล็อกทั้งเอกสารแบบเข้ม หรือ last-write-wins ทั้งไฟล์ เพราะทำให้ของหายโดยผู้ใช้ไม่รู้

เกณฑ์เมื่อจะเปิด Yjs: มีผู้ใช้จริงที่แก้ไฟล์เดียวกันพร้อมกันจน revision conflict รบกวน และมีงบทำให้โฮสต์ WebSocket นิ่ง

## 5. โมเดลสิทธิ์

ระดับ MVP ใช้สิทธิ์ที่ **workspace** ตามบทบาทที่มีอยู่แล้ว เซิร์ฟเวอร์เป็นผู้ตัดสินทุกครั้ง หน้าจอเป็นเพียงคำใบ้

| ความสามารถ | owner | editor | sender | viewer | agent |
|---|---|---|---|---|---|
| ดูบอร์ด/เอกสาร/package | ใช่ | ใช่ | ใช่ | ใช่ | ใช่ |
| แก้บอร์ด/เอกสาร | ใช่ | ใช่ | ไม่ | ไม่ | ใช่ |
| ส่ง package | ใช่ | ไม่ | ใช่ | ไม่ | ไม่ |
| จัดการสมาชิกและการเข้าสู่ระบบ | ใช่ | ไม่ | ไม่ | ไม่ | ไม่ |

กติกาเพิ่ม: ปุ่มส่งต้องซ่อนถ้าส่งไม่ได้ (T5) ลดสิทธิ์ต้องยืนยัน บทบาทเจ้าของเปลี่ยนผ่าน API ไม่ได้ ลิงก์แชร์สาธารณะและสิทธิ์รายบอร์ดเป็นงาน **ถัดไป** (อย่าทำใน MVP เพื่อไม่ให้โมเดลสิทธิ์แตกก่อนเส้นทางหลักนิ่ง) Agent เป็นสมาชิกประเภทหนึ่ง ไม่ใช่ผู้ใช้ลับ ต้องมีขอบเขตและบันทึกการเข้าถึง

## 6. การยืนยันตัวตนและความปลอดภัย

- เซสชันฝั่งเซิร์ฟเวอร์ (คุกกี้ HttpOnly, Secure เมื่อเป็น HTTPS, SameSite) ไม่เก็บรหัสผ่านหรือรหัสลับ SSO ในเบราว์เซอร์
- รหัสลับของวิธีเข้าสู่ระบบเข้ารหัสตอนพัก แล้วไม่ส่งกลับใน GET ตามสัญญา E1 การเปิดใช้ต้องทดสอบสำเร็จก่อน
- โทเคนคำเชิญเก็บเป็นแฮช มีอายุ 7 วัน
- ตรวจสิทธิ์ทุกครั้งที่อ่าน package, ไฟล์รูป, refs และรัน ห้ามเดา uuid แล้วข้าม workspace
- ไม่เขียนรหัสผ่าน โทเคน หรือความลับลงล็อก ตรวจด้วย gitleaks ก่อนเสนอ commit
- อัปโหลดรูปจำกัดชนิดและขนาด ตรวจเนื้อไฟล์
- หน้าเข้าสู่ระบบจำกัดอัตรา ข้อความผิดพลาดไม่บอกว่าอีเมลมีในระบบหรือไม่
- เมื่อย้ายขึ้นโฮสต์จริง บังคับ HTTPS และหมุนรหัสฐานจากไฟล์โปรเจกต์ของ dev-db ตามวิธีกลางของเครื่องนี้
