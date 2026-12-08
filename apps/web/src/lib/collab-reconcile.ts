/** Excalidraw-style element reconciliation by id / version / versionNonce. */

export type ReconcilableElement = {
  id: string;
  version?: number;
  versionNonce?: number;
  isDeleted?: boolean;
  [key: string]: unknown;
};

/** True when remote should replace local for the same id. */
export function shouldKeepRemote(
  local: ReconcilableElement | undefined,
  remote: ReconcilableElement,
): boolean {
  if (!local) return true;
  const lv = Number(local.version ?? 0);
  const rv = Number(remote.version ?? 0);
  if (rv !== lv) return rv > lv;
  return Number(remote.versionNonce ?? 0) > Number(local.versionNonce ?? 0);
}

/**
 * Merge two element lists keyed by id. Higher version wins; ties use versionNonce.
 * Deleted flags follow the winning element.
 */
export function reconcileElements(
  local: ReconcilableElement[],
  remote: ReconcilableElement[],
): ReconcilableElement[] {
  const map = new Map<string, ReconcilableElement>();
  for (const el of local) {
    if (el?.id) map.set(String(el.id), el);
  }
  for (const el of remote) {
    if (!el?.id) continue;
    const id = String(el.id);
    const cur = map.get(id);
    if (shouldKeepRemote(cur, el)) map.set(id, el);
  }
  return Array.from(map.values());
}

/** Apply a Y.Map of id→JSON element into a local scene list. */
export function reconcileFromYMap(
  local: ReconcilableElement[],
  yEntries: Iterable<[string, string]>,
): ReconcilableElement[] {
  const remote: ReconcilableElement[] = [];
  for (const [, raw] of yEntries) {
    try {
      const el = JSON.parse(raw) as ReconcilableElement;
      if (el?.id) remote.push(el);
    } catch {
      /* skip bad */
    }
  }
  return reconcileElements(local, remote);
}
