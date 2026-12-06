/**
 * Idempotent schema + seed for database `boardora` only.
 * Usage: node scripts/migrate.mjs  (from apps/web, with .env.local loaded by caller or DATABASE_URL set)
 */
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import pg from "pg";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = resolve(root, ".env.local");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL missing");
  process.exit(1);
}

// Dynamic import of compiled TS is awkward; call ensure via next is preferred.
// This script only verifies connectivity and prints ready — full migrate runs on first API hit.
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const r = await pool.query("SELECT current_database() AS db");
if (r.rows[0].db !== "boardora") {
  console.error("Refusing to migrate: connected database is not boardora");
  await pool.end();
  process.exit(1);
}
console.log("Connected to boardora. Schema applies on first API request (ensureMigrated).");
await pool.end();
