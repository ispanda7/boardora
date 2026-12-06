import { getPool } from "./db";
import { ideaBoardScene } from "./idea-board-scene";
import { tokenHash, uuid } from "./ids";
import { hashPassword } from "./password";
import { DEMO } from "./seed-ids";

export { DEMO };

declare global {
  // eslint-disable-next-line no-var
  var __boardoraSeeded: boolean | undefined;
}

export async function seedDemo(): Promise<void> {
  if (globalThis.__boardoraSeeded) return;
  const pool = getPool();
  const { rows } = await pool.query<{ n: string }>("SELECT count(*)::text AS n FROM users");
  if (Number(rows[0]?.n) > 0) {
    globalThis.__boardoraSeeded = true;
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const demoHash = hashPassword("boardora-demo");
    await client.query(
      `INSERT INTO users (id, email, password_hash) VALUES
        ($1, 'owner@example.com', $4),
        ($2, 'mali@example.com', $4),
        ($3, 'lead@example.com', $4)`,
      [DEMO.ownerId, DEMO.maliId, DEMO.leadId, demoHash],
    );

    await client.query(
      `INSERT INTO workspaces (id, name, created_by) VALUES
        ($1, 'Design team', $4),
        ($2, 'Client portal', $5),
        ($3, 'Campaign desk', $5)`,
      [DEMO.wsDesign, DEMO.wsClient, DEMO.wsCampaign, DEMO.ownerId, DEMO.leadId],
    );

    const joined = new Date(Date.now() - 30 * 86_400_000).toISOString();
    await client.query(
      `INSERT INTO memberships (workspace_id, user_id, role, joined_at) VALUES
        ($1, $4, 'owner', $7),
        ($1, $5, 'editor', $7),
        ($2, $6, 'owner', $7),
        ($2, $4, 'viewer', $7),
        ($3, $6, 'owner', $7),
        ($3, $4, 'sender', $7)`,
      [DEMO.wsDesign, DEMO.wsClient, DEMO.wsCampaign, DEMO.ownerId, DEMO.maliId, DEMO.leadId, joined],
    );

    const expOk = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const expBad = new Date(Date.now() - 2 * 86_400_000).toISOString();
    await client.query(
      `INSERT INTO invites (token_hash, workspace_id, email, role, invited_by, expires_at) VALUES
        ($1, $3, 'somchai@example.com', 'viewer', $4, $5),
        ($2, $3, 'nida@example.com', 'sender', $4, $6)`,
      [tokenHash(DEMO.inviteOk), tokenHash(DEMO.inviteExpired), DEMO.wsDesign, DEMO.ownerId, expOk, expBad],
    );

    const scene = ideaBoardScene();

    await client.query(
      `INSERT INTO boards (id, workspace_id, name, description, scene, revision)
       VALUES ($1, $2, 'Idea board', 'Seeded demo board', $3::jsonb, 2)`,
      [DEMO.boardIdea, DEMO.wsDesign, JSON.stringify(scene)],
    );

    const content = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 1, object_id: DEMO.blockInDoc },
          content: [{ type: "text", text: "Goal" }],
        },
        {
          type: "paragraph",
          attrs: { object_id: uuid() },
          content: [
            { type: "text", text: "Requirement linked to board object " },
            {
              type: "reference",
              attrs: {
                ref_type: "board",
                ref_id: DEMO.objectOnBoard,
              },
            },
            { type: "text", text: "." },
          ],
        },
      ],
    };

    await client.query(
      `INSERT INTO docs (id, workspace_id, title, content, revision)
       VALUES ($1, $2, 'Launch PRD', $3::jsonb, 1)`,
      [DEMO.docPrd, DEMO.wsDesign, JSON.stringify(content)],
    );

    await client.query(
      `INSERT INTO object_refs (workspace_id, object_id, kind, container_id, label) VALUES
        ($1, $2, 'board', $3, 'AC-01  Package is reproducible'),
        ($1, $4, 'doc', $5, 'Launch PRD')`,
      [DEMO.wsDesign, DEMO.objectOnBoard, DEMO.boardIdea, DEMO.blockInDoc, DEMO.docPrd],
    );

    await client.query(
      `INSERT INTO object_links (workspace_id, from_object, to_object) VALUES ($1, $2, $3)`,
      [DEMO.wsDesign, DEMO.blockInDoc, DEMO.objectOnBoard],
    );

    for (const ws of [DEMO.wsDesign, DEMO.wsClient, DEMO.wsCampaign]) {
      await client.query(`INSERT INTO workspace_auth (workspace_id, sso_required) VALUES ($1, false)`, [ws]);
    }

    await client.query(
      `INSERT INTO doc_comments (id, workspace_id, doc_id, author_id, body, created_at)
       VALUES ($1, $2, $3, $4, $5, now() - interval '12 minutes')`,
      [
        "f6666666-6666-4666-8666-666666666666",
        DEMO.wsDesign,
        DEMO.docPrd,
        DEMO.maliId,
        "AC-01 is already on the Launch path frame. Ready to package?",
      ],
    );

    await client.query("COMMIT");
    globalThis.__boardoraSeeded = true;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
