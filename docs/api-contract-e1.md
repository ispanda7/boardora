# Boardora E1 API contract (frontend draft v0.1, owner: Builder to confirm)

The web app talks only to `WorkspaceApi` in `apps/web/src/lib/api.ts`. A mock implements it today.
Identity and role come from the session; no body ever carries "who I am". Fake data only.

| Call | Method + path | Notes |
|---|---|---|
| list workspaces | GET /v1/workspaces | `[{id,name,my_role}]` |
| get workspace | GET /v1/workspaces/:id | adds `members[{email,role,joined_at,invite_expires_at}]`; 404 if not a member |
| create | POST /v1/workspaces `{name}` | 3–50 chars after trim, unique per user (case-insensitive). 422 `NAME_LENGTH` / `NAME_TAKEN` |
| invite | POST /v1/workspaces/:id/invites `{emails[],role}` | owner only; max 50; role in editor/viewer/sender/agent; TTL 7 days; re-invite renews; returns `{sent,skipped[]}`; Idempotency-Key |
| invite info | GET /v1/invites/:token | `{workspace_name,inviter,role,expires_at,joined}`; unknown token 404 |
| accept | POST /v1/invites/:token/accept | 410 when expired |
| change role | PUT /v1/workspaces/:id/members/:email `{role}` | owner only; owner role cannot be changed; server must not trust the UI's confirm step |
| get auth config | GET /v1/workspaces/:id/auth | per method `{enabled,client_id,has_secret,tested}`, `sso_required`. **Secret never returned** |
| save method | PUT /v1/workspaces/:id/auth/:method `{client_id,secret?}` | secret encrypted at rest; saving clears `tested` and `enabled` |
| test method | POST /v1/workspaces/:id/auth/:method/test | `{ok,code?}`; sets `tested` on success |
| enable/disable | PUT /v1/workspaces/:id/auth/:method/enabled `{enabled}` | 409 `NOT_TESTED` when enabling untested |
| require SSO | PUT /v1/workspaces/:id/auth/sso `{required}` | refused when no method is on |
| public login options | GET /v1/workspaces/:id/login-options | unauthenticated; returns method names only, never client ids |

Role capabilities (UI hint only; server re-checks): owner view/edit/send/manage; editor view/edit; sender view/send; viewer view; agent view/edit.
Open questions for Arch: is there an "admin" role besides owner (stories say owner/admin)? Is `agent` allowed to edit?
