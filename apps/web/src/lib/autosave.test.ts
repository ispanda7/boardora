import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutosave, type SaveState } from "./autosave";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(save: (v: number) => Promise<void>) {
  const states: SaveState[] = [];
  const a = createAutosave<number>({ save, onState: (s) => states.push(s) });
  return { a, states };
}

describe("autosave", () => {
  it("saves once after 2s no matter how many changes came in", async () => {
    const save = vi.fn(async () => {});
    const { a, states } = setup(save);
    a.change(1); a.change(2); a.change(3);
    await vi.advanceTimersByTimeAsync(1999);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(3);
    expect(states).toEqual(["dirty", "saving", "saved"]);
  });

  it("keeps dirty and saves again when content changed during a save", async () => {
    let release!: () => void;
    const save = vi.fn((_v: number) => new Promise<void>((r) => { release = r; }));
    const { a, states } = setup(save);
    a.change(1);
    await vi.advanceTimersByTimeAsync(2000);
    a.change(2); // while saving
    release(); await vi.advanceTimersByTimeAsync(0);
    expect(states.at(-1)).toBe("dirty");
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenLastCalledWith(2);
  });

  it("shows error, retries with backoff, then stops after 3 failures until retry()", async () => {
    const save = vi.fn<(v: number) => Promise<void>>(async () => { throw new Error("x"); });
    const { a, states } = setup(save);
    a.change(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(states.at(-1)).toBe("error");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(3);
    save.mockImplementation(async () => {});
    await a.retry();
    expect(states.at(-1)).toBe("saved");
  });

  it("flush saves immediately", async () => {
    const save = vi.fn(async () => {});
    const { a } = setup(save);
    a.change(7);
    await a.flush();
    expect(save).toHaveBeenCalledWith(7);
    expect(a.state()).toBe("saved");
  });

  it("dispose cancels pending save", async () => {
    const save = vi.fn(async () => {});
    const { a } = setup(save);
    a.change(1); a.dispose();
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).not.toHaveBeenCalled();
  });
});
