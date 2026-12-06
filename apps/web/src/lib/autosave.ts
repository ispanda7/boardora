/**
 * Auto-save for boards and docs (BRD-E2-S1 / S2): saves the latest content at most once per interval while
 * it is changing. States drive the "saving / saved / error" indicator. No timers leak: dispose() stops it.
 */
export type SaveState = "idle" | "dirty" | "saving" | "saved" | "error";

export type Autosave<T> = {
  change(value: T): void;
  /** Save now (explicit save, or before leaving the page). Resolves when the latest content is stored or failed. */
  flush(): Promise<void>;
  /** After an error: try again at once. */
  retry(): Promise<void>;
  dispose(): void;
  state(): SaveState;
};

export const AUTOSAVE_MS = 2000;
const MAX_AUTO_RETRIES = 3;

export function createAutosave<T>(opts: {
  save: (value: T) => Promise<void>;
  onState: (s: SaveState) => void;
  intervalMs?: number;
}): Autosave<T> {
  const interval = opts.intervalMs ?? AUTOSAVE_MS;
  let latest: T | undefined;
  let version = 0; // bumped on every change; a save only clears "dirty" if nothing changed meanwhile
  let state: SaveState = "idle";
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inflight: Promise<void> | null = null;
  let failures = 0;
  let disposed = false;

  const set = (s: SaveState) => { if (s !== state) { state = s; opts.onState(s); } };
  const clear = () => { if (timer) { clearTimeout(timer); timer = null; } };
  const schedule = (ms: number) => { if (!timer && !disposed) timer = setTimeout(() => { timer = null; void run(); }, ms); };

  async function run(): Promise<void> {
    if (disposed || latest === undefined) return;
    if (inflight) return inflight;
    const sentVersion = version;
    const value = latest;
    set("saving");
    inflight = (async () => {
      try {
        await opts.save(value);
        failures = 0;
        if (sentVersion === version) set("saved");
        else { set("dirty"); schedule(interval); }
      } catch {
        failures++;
        set("error");
        // Back off, then give up and wait for the user: an endless retry loop would hide a real outage.
        if (failures < MAX_AUTO_RETRIES) schedule(interval * 2 ** failures);
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  }

  return {
    change(value) {
      if (disposed) return;
      latest = value;
      version++;
      if (state !== "saving") set("dirty");
      schedule(interval);
    },
    async flush() { clear(); if (inflight) await inflight; if (state === "dirty" || state === "error") await run(); },
    async retry() { clear(); failures = 0; await run(); },
    dispose() { disposed = true; clear(); },
    state: () => state,
  };
}
