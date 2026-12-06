import { Pool, type PoolClient, type QueryResultRow } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var __boardoraPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __boardoraMigrated: Promise<void> | undefined;
}

function connectionString(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return url;
}

export function getPool(): Pool {
  if (!globalThis.__boardoraPool) {
    globalThis.__boardoraPool = new Pool({ connectionString: connectionString(), max: 8 });
  }
  return globalThis.__boardoraPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(sql: string, params?: unknown[]) {
  await ensureMigrated();
  return getPool().query<T>(sql, params);
}

export async function withClient<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await ensureMigrated();
  const client = await getPool().connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  id text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY,
  email         text NOT NULL,
  password_hash text,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower ON users (lower(email));

CREATE TABLE IF NOT EXISTS sessions (
  id            uuid PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS workspaces (
  id         uuid PRIMARY KEY,
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES users (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS workspaces_owner_name ON workspaces (created_by, lower(name));

CREATE TABLE IF NOT EXISTS memberships (
  workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role         text NOT NULL CHECK (role IN ('owner','editor','viewer','sender','agent')),
  joined_at    timestamptz,
  PRIMARY KEY (workspace_id, user_id)
);

CREATE TABLE IF NOT EXISTS invites (
  token_hash   bytea PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  email        text NOT NULL,
  role         text NOT NULL CHECK (role IN ('editor','viewer','sender','agent')),
  invited_by   uuid NOT NULL REFERENCES users (id),
  expires_at   timestamptz NOT NULL,
  accepted_at  timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS invites_ws_email_lower ON invites (workspace_id, lower(email)) WHERE accepted_at IS NULL;

CREATE TABLE IF NOT EXISTS auth_methods (
  workspace_id     uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  method           text NOT NULL CHECK (method IN ('google','github','microsoft','ldap','saml','email')),
  client_id        text,
  secret_encrypted bytea,
  tested           boolean NOT NULL DEFAULT false,
  enabled          boolean NOT NULL DEFAULT false,
  PRIMARY KEY (workspace_id, method)
);

CREATE TABLE IF NOT EXISTS workspace_auth (
  workspace_id uuid PRIMARY KEY REFERENCES workspaces (id) ON DELETE CASCADE,
  sso_required boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS boards (
  id           uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  name         text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  description  text NOT NULL DEFAULT '',
  scene        jsonb NOT NULL,
  revision     integer NOT NULL DEFAULT 0,
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS board_versions (
  id       uuid PRIMARY KEY,
  board_id uuid NOT NULL REFERENCES boards (id) ON DELETE CASCADE,
  revision integer NOT NULL,
  scene    jsonb NOT NULL,
  editor   uuid NOT NULL REFERENCES users (id),
  kind     text NOT NULL CHECK (kind IN ('auto','manual')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS docs (
  id           uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  title        text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  content      jsonb NOT NULL,
  revision     integer NOT NULL DEFAULT 0,
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS doc_versions (
  id       uuid PRIMARY KEY,
  doc_id   uuid NOT NULL REFERENCES docs (id) ON DELETE CASCADE,
  revision integer NOT NULL,
  content  jsonb NOT NULL,
  editor   uuid NOT NULL REFERENCES users (id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS images (
  id            uuid PRIMARY KEY,
  workspace_id  uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  content_type  text NOT NULL,
  byte_size     integer NOT NULL,
  storage_key   text NOT NULL,
  storage_driver text NOT NULL DEFAULT 'local',
  created_at    timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE images ADD COLUMN IF NOT EXISTS storage_driver text NOT NULL DEFAULT 'local';

CREATE TABLE IF NOT EXISTS object_refs (
  workspace_id  uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  object_id     uuid NOT NULL,
  kind          text NOT NULL CHECK (kind IN ('board','doc')),
  container_id  uuid NOT NULL,
  label         text,
  PRIMARY KEY (workspace_id, object_id)
);

CREATE TABLE IF NOT EXISTS object_links (
  workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  from_object  uuid NOT NULL,
  to_object    uuid NOT NULL,
  PRIMARY KEY (workspace_id, from_object, to_object)
);

CREATE TABLE IF NOT EXISTS context_packages (
  id            uuid PRIMARY KEY,
  workspace_id  uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  manifest      jsonb NOT NULL,
  content_hash  text NOT NULL,
  created_by    uuid NOT NULL REFERENCES users (id),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS runs (
  id           uuid PRIMARY KEY,
  package_id   uuid NOT NULL REFERENCES context_packages (id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  status       text NOT NULL CHECK (status IN ('queued','running','succeeded','failed')),
  result       jsonb,
  started_at   timestamptz,
  finished_at  timestamptz
);

CREATE TABLE IF NOT EXISTS audit_events (
  id           uuid PRIMARY KEY,
  workspace_id uuid REFERENCES workspaces (id) ON DELETE SET NULL,
  actor_id     uuid,
  action       text NOT NULL,
  target       text,
  at           timestamptz NOT NULL DEFAULT now(),
  detail       jsonb
);

CREATE TABLE IF NOT EXISTS doc_comments (
  id           uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  doc_id       uuid NOT NULL REFERENCES docs (id) ON DELETE CASCADE,
  author_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  body         text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at   timestamptz NOT NULL DEFAULT now(),
  resolved_at  timestamptz
);
CREATE INDEX IF NOT EXISTS doc_comments_doc_created ON doc_comments (doc_id, created_at);

CREATE TABLE IF NOT EXISTS stars (
  user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  object_type  text NOT NULL CHECK (object_type IN ('board','doc')),
  object_id    uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, workspace_id, object_type, object_id)
);
CREATE INDEX IF NOT EXISTS stars_ws_user ON stars (workspace_id, user_id);
`;

async function applySeedPatches(pool: Pool): Promise<void> {
  const { ideaBoardScene } = await import("./idea-board-scene");
  const { DEMO } = await import("./seed-ids");

  const { rows: ideaPatch } = await pool.query<{ id: string }>(
    "SELECT id FROM schema_migrations WHERE id = $1",
    ["idea-board-v2"],
  );
  if (!ideaPatch.length) {
    const scene = ideaBoardScene();
    await pool.query(
      `UPDATE boards SET scene = $1::jsonb, revision = GREATEST(revision, 2), updated_at = now()
       WHERE id = $2`,
      [JSON.stringify(scene), DEMO.boardIdea],
    );
    // Keep object_refs for AC-01 card (label may improve)
    await pool.query(
      `INSERT INTO object_refs (workspace_id, object_id, kind, container_id, label)
       VALUES ($1, $2, 'board', $3, $4)
       ON CONFLICT (workspace_id, object_id) DO UPDATE
       SET label = EXCLUDED.label, container_id = EXCLUDED.container_id`,
      [DEMO.wsDesign, DEMO.objectOnBoard, DEMO.boardIdea, "AC-01  Package is reproducible"],
    );
    await pool.query("INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING", ["idea-board-v2"]);
  }

  const { rows: commentPatch } = await pool.query<{ id: string }>(
    "SELECT id FROM schema_migrations WHERE id = $1",
    ["prd-comment-mali-v1"],
  );
  if (!commentPatch.length) {
    const commentId = "f6666666-6666-4666-8666-666666666666";
    await pool.query(
      `INSERT INTO doc_comments (id, workspace_id, doc_id, author_id, body, created_at)
       VALUES ($1, $2, $3, $4, $5, now() - interval '12 minutes')
       ON CONFLICT (id) DO NOTHING`,
      [
        commentId,
        DEMO.wsDesign,
        DEMO.docPrd,
        DEMO.maliId,
        "AC-01 is already on the Launch path frame. Ready to package?",
      ],
    );
    await pool.query("INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING", ["prd-comment-mali-v1"]);
  }

  const { rows: ideaPatchB } = await pool.query<{ id: string }>(
    "SELECT id FROM schema_migrations WHERE id = $1",
    ["idea-board-v2b"],
  );
  if (!ideaPatchB.length) {
    const scene = ideaBoardScene();
    await pool.query(
      `UPDATE boards SET scene = $1::jsonb, revision = GREATEST(revision, 3), updated_at = now()
       WHERE id = $2`,
      [JSON.stringify(scene), DEMO.boardIdea],
    );
    await pool.query("INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING", ["idea-board-v2b"]);
  }

  const { rows: ideaPatchC } = await pool.query<{ id: string }>(
    "SELECT id FROM schema_migrations WHERE id = $1",
    ["idea-board-v2c"],
  );
  if (!ideaPatchC.length) {
    const scene = ideaBoardScene();
    await pool.query(
      `UPDATE boards SET scene = $1::jsonb, revision = GREATEST(revision, 4), updated_at = now()
       WHERE id = $2`,
      [JSON.stringify(scene), DEMO.boardIdea],
    );
    await pool.query("INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING", ["idea-board-v2c"]);
  }

  const { rows: ideaPatchD } = await pool.query<{ id: string }>(
    "SELECT id FROM schema_migrations WHERE id = $1",
    ["idea-board-v2d"],
  );
  if (!ideaPatchD.length) {
    const scene = ideaBoardScene();
    await pool.query(
      `UPDATE boards SET scene = $1::jsonb, revision = GREATEST(revision, 5), updated_at = now()
       WHERE id = $2`,
      [JSON.stringify(scene), DEMO.boardIdea],
    );
    await pool.query("INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING", ["idea-board-v2d"]);
  }

  const { rows: prdHeading } = await pool.query<{ id: string }>(
    "SELECT id FROM schema_migrations WHERE id = $1",
    ["prd-heading-v1"],
  );
  if (!prdHeading.length) {
    const { rows: docs } = await pool.query<{ content: unknown; revision: number }>(
      `SELECT content, revision FROM docs WHERE id = $1`,
      [DEMO.docPrd],
    );
    const doc = docs[0];
    if (doc) {
      const content = doc.content as {
        type?: string;
        content?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
      };
      const first = content?.content?.[0];
      const headingText = first?.type === "heading" ? (first.content ?? []).map((n) => n.text ?? "").join("") : "";
      if (headingText === "Launch PRD") {
        const next = structuredClone(content) as typeof content;
        if (next.content?.[0]?.content?.[0]) {
          next.content[0].content![0].text = "Goal";
        }
        await pool.query(
          `UPDATE docs SET content = $1::jsonb, revision = GREATEST(revision, $2), updated_at = now() WHERE id = $3`,
          [JSON.stringify(next), doc.revision + 1, DEMO.docPrd],
        );
      }
    }
    await pool.query("INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING", ["prd-heading-v1"]);
  }

  const { rows: ideaPatchE } = await pool.query<{ id: string }>(
    "SELECT id FROM schema_migrations WHERE id = $1",
    ["idea-board-v2e"],
  );
  if (!ideaPatchE.length) {
    const { boardElementLabel } = await import("./board-element-label");
    const { objectIdOf } = await import("./object-ids");
    const scene = ideaBoardScene();
    await pool.query(
      `UPDATE boards SET scene = $1::jsonb, revision = GREATEST(revision, 6), updated_at = now()
       WHERE id = $2`,
      [JSON.stringify(scene), DEMO.boardIdea],
    );
    const els = scene.elements as Parameters<typeof boardElementLabel>[0][];
    for (const el of els) {
      const oid = objectIdOf(el as never);
      if (!oid) continue;
      const label = boardElementLabel(el, els);
      await pool.query(
        `INSERT INTO object_refs (workspace_id, object_id, kind, container_id, label)
         VALUES ($1, $2, 'board', $3, $4)
         ON CONFLICT (workspace_id, object_id) DO UPDATE
         SET label = EXCLUDED.label, container_id = EXCLUDED.container_id`,
        [DEMO.wsDesign, oid, DEMO.boardIdea, label],
      );
    }
    await pool.query("INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING", ["idea-board-v2e"]);
  }

  const { rows: purgeE2e } = await pool.query<{ id: string }>(
    "SELECT id FROM schema_migrations WHERE id = $1",
    ["purge-e2e-comments-v1"],
  );
  if (!purgeE2e.length) {
    await pool.query(`DELETE FROM doc_comments WHERE body LIKE 'e2e comment %'`);
    await pool.query("INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING", ["purge-e2e-comments-v1"]);
  }

  const { rows: purgeE2e2 } = await pool.query<{ id: string }>(
    "SELECT id FROM schema_migrations WHERE id = $1",
    ["purge-e2e-comments-v2"],
  );
  if (!purgeE2e2.length) {
    await pool.query(`DELETE FROM doc_comments WHERE body LIKE 'e2e comment %'`);
    await pool.query("INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING", ["purge-e2e-comments-v2"]);
  }

  // Free title/body text (no container binding) + sticky wrap + refreshed object_refs labels.
  const { rows: ideaPatchF } = await pool.query<{ id: string }>(
    "SELECT id FROM schema_migrations WHERE id = $1",
    ["idea-board-v2f"],
  );
  if (!ideaPatchF.length) {
    const { boardElementLabel } = await import("./board-element-label");
    const { objectIdOf } = await import("./object-ids");
    const scene = ideaBoardScene();
    await pool.query(
      `UPDATE boards SET scene = $1::jsonb, revision = GREATEST(revision, 7), updated_at = now()
       WHERE id = $2`,
      [JSON.stringify(scene), DEMO.boardIdea],
    );
    const els = scene.elements as Parameters<typeof boardElementLabel>[0][];
    for (const el of els) {
      const oid = objectIdOf(el as never);
      if (!oid) continue;
      const label = boardElementLabel(el, els);
      await pool.query(
        `INSERT INTO object_refs (workspace_id, object_id, kind, container_id, label)
         VALUES ($1, $2, 'board', $3, $4)
         ON CONFLICT (workspace_id, object_id) DO UPDATE
         SET label = EXCLUDED.label, container_id = EXCLUDED.container_id`,
        [DEMO.wsDesign, oid, DEMO.boardIdea, label],
      );
    }
    await pool.query("INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING", ["idea-board-v2f"]);
  }
}

export async function ensureMigrated(): Promise<void> {
  if (!globalThis.__boardoraMigrated) {
    globalThis.__boardoraMigrated = (async () => {
      const pool = getPool();
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query(SCHEMA_SQL);
        const { rows } = await client.query<{ id: string }>("SELECT id FROM schema_migrations WHERE id = $1", ["v1"]);
        if (!rows.length) {
          await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", ["v1"]);
        }
        await client.query("COMMIT");
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
      const { seedDemo } = await import("./seed");
      await seedDemo();
      await applySeedPatches(pool);
    })().catch((e) => {
      globalThis.__boardoraMigrated = undefined;
      throw e;
    });
  }
  return globalThis.__boardoraMigrated;
}
