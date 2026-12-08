import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Load apps/web/.env.local into process.env without printing values. */
export function loadEnvLocal() {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const p = path.join(dir, "..", ".env.local");
  try {
    if (!fs.existsSync(p)) return;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m) continue;
      const key = m[1];
      let val = m[2] ?? "";
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
  } catch {
    /* ignore */
  }
}
