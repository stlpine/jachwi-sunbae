import type { Analysis } from "@jachwi/shared";
import { describe, expect, it } from "vitest";
import { deviceKey, Store } from "./store.ts";

const ANALYSIS: Analysis = {
  sample: false,
  standardBased: true,
  differences: { changed: 0, added: 0, missing: [] },
  values: [],
  monthlyCost: null,
  items: [],
  uncoveredLines: 0,
};

function clock(...times: string[]) {
  let i = 0;
  return () => new Date(times[Math.min(i++, times.length - 1)] ?? 0);
}

describe("Store", () => {
  it("lists a device's analyses newest first, and no one else's", () => {
    const store = new Store(":memory:", {
      now: clock("2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z"),
    });
    const older = store.addAnalysis("a", ANALYSIS);
    const newer = store.addAnalysis("a", ANALYSIS);
    store.addAnalysis("b", ANALYSIS);
    expect(store.list("a").map((s) => s.id)).toEqual([newer.id, older.id]);
    expect(store.get("b", older.id)).toBeNull();
  });

  it("saves confirmed values for the owner only", () => {
    const store = new Store(":memory:");
    const { id } = store.addAnalysis("a", ANALYSIS);
    expect(store.setConfirmed("b", id, { balanceDate: "2027-02-20" })).toBe(false);
    expect(store.setConfirmed("a", id, { balanceDate: "2027-02-20" })).toBe(true);
    expect(store.get("a", id)?.confirmed).toEqual({ balanceDate: "2027-02-20" });
  });

  it("keeps the first check-off time and forgets unchecked items", () => {
    const store = new Store(":memory:", {
      now: clock("2026-12-01T00:00:00Z", "2026-12-03T09:00:00Z", "2026-12-04T09:00:00Z"),
    });
    const { id } = store.addAnalysis("a", ANALYSIS);
    expect(store.setDone("a", id, "basic-meters", true)).toBe("2026-12-03T09:00:00.000Z");
    expect(store.setDone("a", id, "basic-meters", true)).toBe("2026-12-03T09:00:00.000Z");
    expect(store.get("a", id)?.done).toEqual({ "basic-meters": "2026-12-03T09:00:00.000Z" });
    expect(store.setDone("a", id, "basic-meters", false)).toBeNull();
    expect(store.get("a", id)?.done).toEqual({});
    expect(store.setDone("b", id, "basic-meters", true)).toBeUndefined();
  });

  it("hashes device tokens", () => {
    expect(deviceKey("token")).toMatch(/^[0-9a-f]{64}$/);
    expect(deviceKey("token")).not.toContain("token");
  });
});
