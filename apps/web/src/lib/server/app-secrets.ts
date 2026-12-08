import { randomBytes } from "crypto";
import { query } from "@/lib/db";

/** Read or create a named server secret stored in `app_secrets` (never logged). */
export async function getOrCreateAppSecret(id: string, bytes = 32): Promise<string> {
  const { rows } = await query<{ value: string }>(`SELECT value FROM app_secrets WHERE id = $1`, [id]);
  if (rows[0]?.value) return rows[0].value;
  const value = randomBytes(bytes).toString("base64url");
  await query(
    `INSERT INTO app_secrets (id, value) VALUES ($1, $2)
     ON CONFLICT (id) DO NOTHING`,
    [id, value],
  );
  const again = await query<{ value: string }>(`SELECT value FROM app_secrets WHERE id = $1`, [id]);
  return again.rows[0]!.value;
}

export async function sessionSecret(): Promise<string> {
  if (process.env.SESSION_SECRET?.trim()) return process.env.SESSION_SECRET.trim();
  return getOrCreateAppSecret("session_secret");
}
