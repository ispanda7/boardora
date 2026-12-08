import { collabDocName, type CollabDocKind } from "../collab-ticket";
import { query } from "../db";

/**
 * Drop the persisted Yjs state so the next collab load re-seeds from docs.content / boards.scene.
 * Called after a REST restore. Peers connected right now still hold the old state in memory and
 * must reload (leftover for the UI: tell open editors to refresh after restore).
 */
export async function resetCollabState(kind: CollabDocKind, id: string): Promise<void> {
  await query(`DELETE FROM collab_docs WHERE name = $1`, [collabDocName(kind, id)]).catch(() => undefined);
}
