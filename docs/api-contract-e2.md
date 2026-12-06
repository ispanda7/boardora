# Boardora E2 API contract (frontend draft v0.1, owner: Builder to confirm)

Web app talks only to `BoardApi` (`lib/boards.ts`), `DocApi` (`lib/docs.ts`), `RefApi` (`lib/refs-api.ts`). Mocks today.

| Call | Method + path | Notes |
|---|---|---|
| list / create board | GET, POST /v1/workspaces/:id/boards `{name,description}` | name 1–80 |
| get board | GET /v1/boards/:id | `{scene:{elements[],appState},revision,versions[{id,at,editor,kind}]}` |
| save board | PUT /v1/boards/:id `{scene,base_revision}` | **409 `conflict`** with current revision when base is stale. Client sends at most one save / 2 s. Snapshot row every 5 min or on explicit save |
| list / create doc | GET, POST /v1/workspaces/:id/docs `{title}` | title 1–120 |
| get / save doc | GET /v1/docs/:id, PUT `{content,base_revision}` | content = Tiptap JSON; same 409 rule |
| list / create comments | GET, POST /v1/docs/:id/comments `{body}` | body 1–2000; members only |
| resolve comment | POST /v1/docs/:id/comments/:commentId/resolve | author, editor, or owner |
| delete comment | DELETE /v1/docs/:id/comments/:commentId | **author or workspace owner only**; CSRF Origin check |
| upload image | POST /v1/workspaces/:id/images (multipart) | png/jpeg/webp/gif, ≤5 MB, **no SVG**; server re-checks type by content, not by header; returns `{url}` |
| link targets | GET /v1/workspaces/:id/refs/targets | `[{ref:{type,object_id},label,container,href}]`, only what the viewer may read; board labels prefer `customData.ref_label` / contained text over raw type |
| resolve | POST /v1/workspaces/:id/refs/resolve `{object_ids[]}` | `{id:{status:"ok",target}|{status:"broken"}}` |

## object_id rules (please enforce server-side too)
- Board element: UUID in `customData.object_id`; client assigns on creation and re-mints on duplicates. Server must reject duplicates within a board and keep ids stable across saves.
- Doc block: UUID in node attr `object_id` on paragraph, heading, lists, list/task items, code block, blockquote, image.
- Reference text form: `[board:<uuid>]` / `[doc:<uuid>]` (doc node `reference` with `ref_type`,`ref_id`). Plain-text/Markdown serialisation uses that token.
- Deleting a board element/doc block: frontend shows broken-link badge from `resolve`; the "warn before deleting something that has incoming links" check (S3 AC) needs `GET /v1/workspaces/:id/refs/incoming?object_id=` — **not built in UI yet**, waiting for BRD-E2-S3-1.

## Open questions
- Board annotation referencing a doc section (story S3 desc.): UI jump works doc→board and doc→doc; board→doc annotation not built (needs Excalidraw custom element design).
- Tables in docs: not in toolbar (story lists tables; AC does not).
