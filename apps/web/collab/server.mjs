/**
 * Self-hosted Hocuspocus collab server for Boardora docs/boards.
 * Start: pnpm collab  (listens 0.0.0.0:COLLAB_PORT default 3101)
 */
import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import pg from "pg";
import * as Y from "yjs";
import { Server } from "@hocuspocus/server";
import { Database } from "@hocuspocus/extension-database";
import { getSchema, Extension, Node } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { yDocToProsemirrorJSON, prosemirrorJSONToYDoc } from "y-prosemirror";
import { loadEnvLocal } from "./load-env.mjs";

loadEnvLocal();

function cryptoRandomUuid() {
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const PORT = Number(process.env.COLLAB_PORT || 3101);
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("collab: DATABASE_URL is not set");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 6 });
const lastEditors = new Map();

const BlockAttrs = Extension.create({
  name: "blockIds",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading", "codeBlock", "blockquote", "taskItem", "listItem", "image"],
        attributes: {
          object_id: { default: null },
        },
      },
    ];
  },
});

const Reference = Node.create({
  name: "reference",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return {
      ref_id: { default: null },
      ref_type: { default: null },
      label: { default: null },
      object_id: { default: null },
      type: { default: null },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-reference]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", { "data-reference": "", ...HTMLAttributes }];
  },
});

const tipTapSchema = getSchema([
  StarterKit.configure({ undoRedo: false }),
  Image,
  TaskList,
  TaskItem.configure({ nested: true }),
  Table,
  TableRow,
  TableCell,
  TableHeader,
  BlockAttrs,
  Reference,
]);

async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS collab_docs (
      name text PRIMARY KEY,
      state bytea NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS app_secrets (
      id text PRIMARY KEY,
      value text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `);
}

/** search_text is added by the web app migration; ensure it here too in case collab boots first. */
async function ensureSearchColumns() {
  for (const t of ["boards", "docs"]) {
    try {
      await pool.query(`ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS search_text text`);
    } catch {
      /* table not created yet (web app has not migrated): persist will retry later */
    }
  }
}

async function getOrCreateSecret(id) {
  const { rows } = await pool.query(`SELECT value FROM app_secrets WHERE id = $1`, [id]);
  if (rows[0]?.value) return rows[0].value;
  const value = randomBytes(32).toString("base64url");
  await pool.query(`INSERT INTO app_secrets (id, value) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING`, [
    id,
    value,
  ]);
  const again = await pool.query(`SELECT value FROM app_secrets WHERE id = $1`, [id]);
  return again.rows[0].value;
}

function verifyTicket(secret, ticket, now = Date.now()) {
  const parts = String(ticket || "").split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload?.doc || !payload.uid || typeof payload.exp !== "number") return null;
    if (payload.exp < now) return null;
    if (payload.ro !== 0 && payload.ro !== 1) return null;
    return payload;
  } catch {
    return null;
  }
}

function parseName(name) {
  const m = /^(doc|board):([0-9a-f-]{36})$/i.exec(name || "");
  if (!m) return null;
  return { kind: m[1].toLowerCase(), id: m[2].toLowerCase() };
}

function textOf(n) {
  return (n.text ?? "") + (n.content ?? []).map(textOf).join("");
}

const DOC_BLOCKS = new Set(["paragraph", "heading", "codeBlock", "blockquote", "taskItem", "listItem", "image"]);

async function syncDocRefs(client, workspaceId, docId, content) {
  const { rows: old } = await client.query(
    `SELECT object_id FROM object_refs WHERE workspace_id = $1 AND container_id = $2 AND kind = 'doc'`,
    [workspaceId, docId],
  );
  if (old.length) {
    await client.query(`DELETE FROM object_links WHERE workspace_id = $1 AND from_object = ANY($2::uuid[])`, [
      workspaceId,
      old.map((o) => o.object_id),
    ]);
  }
  await client.query(`DELETE FROM object_refs WHERE workspace_id = $1 AND container_id = $2 AND kind = 'doc'`, [
    workspaceId,
    docId,
  ]);

  async function walk(n, parentBlockId) {
    let blockId = parentBlockId;
    const id = n.attrs?.object_id ?? null;
    if (n.type && DOC_BLOCKS.has(n.type) && id) {
      blockId = id;
      const label = (n.type === "image" ? "image" : textOf(n)).trim().slice(0, 60) || n.type;
      await client.query(
        `INSERT INTO object_refs (workspace_id, object_id, kind, container_id, label)
         VALUES ($1, $2, 'doc', $3, $4)
         ON CONFLICT (workspace_id, object_id) DO UPDATE SET label = EXCLUDED.label, container_id = EXCLUDED.container_id`,
        [workspaceId, id, docId, label],
      );
    }
    const toId = n.attrs?.ref_id ?? n.attrs?.object_id;
    if (n.type === "reference" && toId && blockId) {
      await client.query(
        `INSERT INTO object_links (workspace_id, from_object, to_object)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [workspaceId, blockId, toId],
      );
    }
    for (const c of n.content ?? []) await walk(c, blockId);
  }
  await walk(content, null);
}

// Keep in sync with src/lib/search-text.ts (search_text is maintained on every save, no triggers).
function flatSearchText(parts) {
  const s = parts.join(" ").replace(/\s+/g, " ").trim();
  return s.length > 20000 ? s.slice(0, 20000) : s;
}

function boardSearchText(name, scene) {
  const parts = [name];
  for (const el of scene?.elements ?? []) {
    if (!el || el.isDeleted) continue;
    if (typeof el.text === "string" && el.text.trim()) parts.push(el.text);
    else if (typeof el.name === "string" && el.name.trim()) parts.push(el.name);
  }
  return flatSearchText(parts);
}

function docSearchText(title, content) {
  const parts = [title, " "];
  const walk = (n) => {
    if (typeof n.text === "string") parts.push(n.text);
    else if (n.type === "reference" && n.attrs?.label) parts.push(String(n.attrs.label));
    for (const c of n.content ?? []) walk(c);
    if (["paragraph", "heading", "listItem", "taskItem", "codeBlock", "blockquote"].includes(n.type)) parts.push(" ");
  };
  if (content && typeof content === "object") walk(content);
  return flatSearchText(parts);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function syncBoardRefs(client, workspaceId, boardId, scene) {
  const { rows: oldRefs } = await client.query(
    `SELECT object_id FROM object_refs WHERE workspace_id = $1 AND container_id = $2 AND kind = 'board'`,
    [workspaceId, boardId],
  );
  if (oldRefs.length) {
    await client.query(`DELETE FROM object_links WHERE workspace_id = $1 AND from_object = ANY($2::uuid[])`, [
      workspaceId,
      oldRefs.map((o) => o.object_id),
    ]);
  }
  await client.query(`DELETE FROM object_refs WHERE workspace_id = $1 AND container_id = $2 AND kind = 'board'`, [
    workspaceId,
    boardId,
  ]);
  for (const el of scene.elements ?? []) {
    if (el?.isDeleted) continue;
    const oid = el?.customData?.object_id;
    if (!oid) continue;
    const label =
      (typeof el.text === "string" && el.text.trim().slice(0, 60)) ||
      (typeof el.name === "string" && el.name.trim().slice(0, 60)) ||
      String(el.type || "object");
    await client.query(
      `INSERT INTO object_refs (workspace_id, object_id, kind, container_id, label)
       VALUES ($1, $2, 'board', $3, $4)
       ON CONFLICT (workspace_id, object_id) DO UPDATE SET label = EXCLUDED.label, container_id = EXCLUDED.container_id`,
      [workspaceId, oid, boardId, label],
    );
    // F-BOARD-5: element -> referenced doc block / object link.
    const to = el.customData?.ref_id ?? el.ref_id;
    if (typeof to === "string" && UUID_RE.test(to) && to !== oid) {
      await client.query(
        `INSERT INTO object_links (workspace_id, from_object, to_object) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [workspaceId, oid, to],
      );
    }
  }
}

async function seedDocIfEmpty(document, id) {
  const frag = document.getXmlFragment("default");
  if (frag.length > 0) return;
  const { rows } = await pool.query(`SELECT content FROM docs WHERE id = $1`, [id]);
  const content = rows[0]?.content;
  if (!content) return;
  try {
    const seeded = prosemirrorJSONToYDoc(tipTapSchema, content, "default");
    Y.applyUpdate(document, Y.encodeStateAsUpdate(seeded));
  } catch (e) {
    console.error("collab: doc seed failed", id, e?.message || e);
  }
}

async function seedBoardIfEmpty(document, id) {
  const yElements = document.getMap("elements");
  if (yElements.size > 0) return;
  const { rows } = await pool.query(`SELECT scene FROM boards WHERE id = $1`, [id]);
  const scene = rows[0]?.scene;
  if (!scene?.elements?.length) return;
  document.transact(() => {
    for (const el of scene.elements) {
      if (!el?.id) continue;
      yElements.set(String(el.id), JSON.stringify(el));
    }
  });
}

async function persistDocSnapshot(documentName, document) {
  const parsed = parseName(documentName);
  if (!parsed || parsed.kind !== "doc") return;
  let json;
  try {
    json = yDocToProsemirrorJSON(document, "default");
  } catch (e) {
    console.error("collab: doc json extract failed", e?.message || e);
    return;
  }
  if (!json || json.type !== "doc") return;
  const editorId = lastEditors.get(documentName) || null;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `SELECT workspace_id, revision, title FROM docs WHERE id = $1 FOR UPDATE`,
      [parsed.id],
    );
    const d = rows[0];
    if (!d) {
      await client.query("ROLLBACK");
      return;
    }
    const next = d.revision + 1;
    await client.query(
      `UPDATE docs SET content = $1::jsonb, revision = $2, search_text = $3, updated_at = now() WHERE id = $4`,
      [JSON.stringify(json), next, docSearchText(d.title, json), parsed.id],
    );
    if (editorId) {
      await client.query(
        `INSERT INTO doc_versions (id, doc_id, revision, content, editor) VALUES ($1, $2, $3, $4::jsonb, $5)`,
        [cryptoRandomUuid(), parsed.id, next, JSON.stringify(json), editorId],
      );
    }
    await syncDocRefs(client, d.workspace_id, parsed.id, json);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    console.error("collab: doc persist failed", e?.message || e);
  } finally {
    client.release();
  }
}

async function persistBoardSnapshot(documentName, document) {
  const parsed = parseName(documentName);
  if (!parsed || parsed.kind !== "board") return;
  const yElements = document.getMap("elements");
  const elements = [];
  for (const [, raw] of yElements.entries()) {
    try {
      const el = JSON.parse(raw);
      if (el?.id) elements.push(el);
    } catch {
      /* skip */
    }
  }
  const scene = { elements, appState: { viewBackgroundColor: "transparent" } };
  const editorId = lastEditors.get(documentName) || null;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `SELECT workspace_id, revision, scene, name FROM boards WHERE id = $1 FOR UPDATE`,
      [parsed.id],
    );
    const b = rows[0];
    if (!b) {
      await client.query("ROLLBACK");
      return;
    }
    const next = b.revision + 1;
    await client.query(
      `UPDATE boards SET scene = $1::jsonb, revision = $2, search_text = $3, updated_at = now() WHERE id = $4`,
      [JSON.stringify(scene), next, boardSearchText(b.name, scene), parsed.id],
    );
    if (editorId) {
      const { rows: last } = await client.query(
        `SELECT created_at FROM board_versions WHERE board_id = $1 ORDER BY created_at DESC LIMIT 1`,
        [parsed.id],
      );
      const needSnap = !last[0] || Date.now() - new Date(last[0].created_at).getTime() >= 300_000;
      if (needSnap) {
        await client.query(
          `INSERT INTO board_versions (id, board_id, revision, scene, editor, kind)
           VALUES ($1, $2, $3, $4::jsonb, $5, 'auto')`,
          [cryptoRandomUuid(), parsed.id, next, JSON.stringify(scene), editorId],
        );
      }
    }
    await syncBoardRefs(client, b.workspace_id, parsed.id, scene);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    console.error("collab: board persist failed", e?.message || e);
  } finally {
    client.release();
  }
}

await ensureSchema();
await ensureSearchColumns();
const collabSecret = await getOrCreateSecret("collab_hmac");

const server = new Server({
  name: "boardora-collab",
  address: "0.0.0.0",
  port: PORT,
  debounce: 2000,
  maxDebounce: 10000,
  extensions: [
    new Database({
      fetch: async ({ documentName }) => {
        const { rows } = await pool.query(`SELECT state FROM collab_docs WHERE name = $1`, [documentName]);
        if (!rows[0]?.state) return null;
        return rows[0].state;
      },
      store: async ({ documentName, state }) => {
        await pool.query(
          `INSERT INTO collab_docs (name, state, updated_at) VALUES ($1, $2, now())
           ON CONFLICT (name) DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
          [documentName, state],
        );
      },
    }),
  ],

  async onAuthenticate({ token, documentName, connectionConfig }) {
    const payload = verifyTicket(collabSecret, token);
    if (!payload) throw new Error("unauthorized");
    if (payload.doc !== documentName) throw new Error("doc mismatch");
    connectionConfig.readOnly = payload.ro === 1;
    lastEditors.set(documentName, payload.uid);
    return {
      userId: payload.uid,
      email: payload.email,
      name: payload.name,
      readOnly: payload.ro === 1,
    };
  },

  async onLoadDocument({ documentName, document }) {
    const parsed = parseName(documentName);
    if (!parsed) return;
    if (parsed.kind === "doc") await seedDocIfEmpty(document, parsed.id);
    else if (parsed.kind === "board") await seedBoardIfEmpty(document, parsed.id);
  },

  async onChange({ documentName, context }) {
    if (context?.userId) lastEditors.set(documentName, context.userId);
  },

  async onStoreDocument({ documentName, document }) {
    const parsed = parseName(documentName);
    if (!parsed) return;
    if (parsed.kind === "doc") await persistDocSnapshot(documentName, document);
    else if (parsed.kind === "board") await persistBoardSnapshot(documentName, document);
  },
});

server.listen().then(() => {
  console.log(`boardora collab listening on 0.0.0.0:${PORT}`);
});
