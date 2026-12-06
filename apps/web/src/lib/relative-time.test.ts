import { describe, expect, it } from "vitest";
import { dayKeyBangkok, groupByDay, relativeTimeMeta } from "./relative-time";

describe("relativeTimeMeta", () => {
  const now = new Date("2026-12-06T14:00:00+07:00");
  it("just now", () => {
    expect(relativeTimeMeta(new Date(now.getTime() - 10_000), now).kind).toBe("just_now");
  });
  it("minutes", () => {
    expect(relativeTimeMeta(new Date(now.getTime() - 5 * 60_000), now)).toEqual({ kind: "minutes", n: 5 });
  });
  it("yesterday", () => {
    const y = new Date("2026-12-05T10:00:00+07:00");
    expect(relativeTimeMeta(y, now).kind).toBe("yesterday");
  });
});

describe("groupByDay", () => {
  it("groups newest first", () => {
    const g = groupByDay([
      { at: "2026-12-05T10:00:00+07:00", id: 1 },
      { at: "2026-12-06T09:00:00+07:00", id: 2 },
      { at: "2026-12-06T11:00:00+07:00", id: 3 },
    ]);
    expect(g[0]!.day).toBe(dayKeyBangkok("2026-12-06T09:00:00+07:00"));
    expect(g[0]!.items).toHaveLength(2);
  });
});
