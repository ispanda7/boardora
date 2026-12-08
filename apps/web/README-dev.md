# Boardora web — local dev

## Processes

| Process | Port | Command | Notes |
| --- | --- | --- | --- |
| Next.js app | `3100` | `pnpm dev` (or detached `next dev -H 0.0.0.0 -p 3100`) | Shared Docker: Postgres, MinIO, Keycloak, Mailpit |
| Collab (Hocuspocus / Yjs) | `3101` | `pnpm collab` | WebSocket realtime for docs + boards |

### Detached start (Windows PowerShell)

App:

```powershell
Start-Process -FilePath "C:\Program Files\nodejs\node.exe" `
  -ArgumentList "node_modules/next/dist/bin/next","dev","-H","0.0.0.0","-p","3100" `
  -WorkingDirectory "D:\dev\20-products\boardora\apps\web" `
  -WindowStyle Hidden `
  -RedirectStandardOutput D:\dev\grokbot\tempfile\boardora-dev-out.log `
  -RedirectStandardError D:\dev\grokbot\tempfile\boardora-dev-err.log
```

Collab:

```powershell
Start-Process -FilePath "C:\Program Files\nodejs\node.exe" `
  -ArgumentList "collab/server.mjs" `
  -WorkingDirectory "D:\dev\20-products\boardora\apps\web" `
  -WindowStyle Hidden `
  -RedirectStandardOutput D:\dev\grokbot\tempfile\boardora-collab-out.log `
  -RedirectStandardError D:\dev\grokbot\tempfile\boardora-collab-err.log
```

Or: `pnpm collab` in a terminal.

## Env (names only)

Uses `apps/web/.env.local`: `DATABASE_URL`, MinIO, Keycloak, SMTP/Mailpit, `APP_BASE_URL`.

Optional collab keys (non-secret):

- `COLLAB_PORT` — default `3101`
- `COLLAB_WS_URL` — WebSocket URL returned by `/api/v1/collab/ticket` (default `ws://127.0.0.1:3101`)

The HMAC shared between Next and the collab process lives in Postgres `app_secrets` (`collab_hmac`), not in env files.

## Remote access

Port `3101` needs the same Tailscale-only firewall allow rule as `3100` (owner action). Do not open it broadly.
