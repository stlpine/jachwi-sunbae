import { describe, expect, it } from "vitest";
import { Store } from "../store/store.ts";
import { DEFAULT_LIMITS, Guard, type Limits, limitsFromEnv, RequestRate } from "./guard.ts";

function setup(limits: Partial<Limits> = {}) {
  let now = new Date("2026-12-05T00:00:00Z");
  const clock = () => now;
  const store = new Store(":memory:", { now: clock });
  const guard = new Guard(store, { ...DEFAULT_LIMITS, ...limits }, clock);
  return { store, guard, advance: (ms: number) => (now = new Date(now.getTime() + ms)) };
}
const HOUR = 3_600_000;
// "ok" (releasing the slot at once) or the refusal code.
function admitted(a: ReturnType<Guard["admitAnalysis"]>) {
  if (!a.ok) return a.code;
  a.release();
  return "ok";
}

describe("Guard.admitAnalysis", () => {
  it("limits a device per 24 hours, then lets it back in", () => {
    const { guard, advance } = setup({ analysesPerDevice: 2 });
    expect(admitted(guard.admitAnalysis("d1", "1.1.1.1"))).toBe("ok");
    expect(admitted(guard.admitAnalysis("d1", "1.1.1.1"))).toBe("ok");
    expect(admitted(guard.admitAnalysis("d1", "1.1.1.1"))).toBe("rate_limited");
    expect(admitted(guard.admitAnalysis("d2", "1.1.1.1"))).toBe("ok"); // another device
    advance(24 * HOUR + 1);
    expect(admitted(guard.admitAnalysis("d1", "1.1.1.1"))).toBe("ok");
  });

  it("limits an IP even when the device token keeps changing", () => {
    const { guard } = setup({ analysesPerIp: 3 });
    const results = ["a", "b", "c", "d"].map((d) => admitted(guard.admitAnalysis(d, "2.2.2.2")));
    expect(results).toEqual(["ok", "ok", "ok", "rate_limited"]);
    expect(admitted(guard.admitAnalysis("e", "3.3.3.3"))).toBe("ok");
  });

  it("stops everyone once the daily count or the LLM budget is spent", () => {
    const counted = setup({ analysesPerDay: 2 });
    admitted(counted.guard.admitAnalysis("a", "1.1.1.1"));
    admitted(counted.guard.admitAnalysis("b", "2.2.2.2"));
    expect(admitted(counted.guard.admitAnalysis("c", "3.3.3.3"))).toBe("daily_limit");

    const priced = setup({ dailyBudgetUsd: 1 });
    priced.store.recordLlmCost("reading", "claude-sonnet-5-5", 0.6);
    expect(admitted(priced.guard.admitAnalysis("a", "1.1.1.1"))).toBe("ok");
    priced.store.recordLlmCost("details", "claude-sonnet-5-5", 0.5);
    expect(admitted(priced.guard.admitAnalysis("b", "2.2.2.2"))).toBe("daily_limit");
    priced.advance(24 * HOUR + 1);
    expect(admitted(priced.guard.admitAnalysis("b", "2.2.2.2"))).toBe("ok");
  });

  it("caps analyses running at once, and frees the slot when one ends", () => {
    const { guard } = setup({ maxConcurrent: 1 });
    const first = guard.admitAnalysis("a", "1.1.1.1");
    expect(first.ok).toBe(true);
    expect(admitted(guard.admitAnalysis("b", "2.2.2.2"))).toBe("llm_busy");
    if (first.ok) {
      first.release();
      first.release(); // twice is harmless
    }
    expect(admitted(guard.admitAnalysis("b", "2.2.2.2"))).toBe("ok");
  });
});

describe("photos and defects", () => {
  it("caps photos per analysis and per IP", () => {
    const { store, guard } = setup({ photosPerIp: 2 });
    const { id } = store.addAnalysis("d", {
      sample: false,
      standardBased: true,
      differences: { changed: 0, added: 0, missing: [] },
      values: [],
      monthlyCost: null,
      items: [],
      uncoveredLines: 0,
    });
    expect(guard.admitPhoto("d", "1.1.1.1", id).ok).toBe(true);
    expect(guard.admitPhoto("d", "1.1.1.1", id).ok).toBe(true);
    expect(guard.admitPhoto("d", "1.1.1.1", id)).toEqual({ ok: false, code: "rate_limited" });
  });
});

describe("limitsFromEnv", () => {
  it("reads overrides and refuses nonsense", () => {
    expect(limitsFromEnv({ LIMIT_DAILY_BUDGET_USD: "2.5" }).dailyBudgetUsd).toBe(2.5);
    expect(limitsFromEnv({}).analysesPerDevice).toBe(5);
    expect(limitsFromEnv({ LIMIT_REQUESTS_PER_MINUTE: "600" }).requestsPerMinute).toBe(600);
    expect(() => limitsFromEnv({ LIMIT_ANALYSES_PER_IP: "lots" })).toThrow(/LIMIT_ANALYSES_PER_IP/);
  });
});

describe("RequestRate", () => {
  it("allows a burst per window, per IP", () => {
    let t = 0;
    const rate = new RequestRate(3, 60_000, () => t);
    expect([1, 2, 3, 4].map(() => rate.allow("1.1.1.1"))).toEqual([true, true, true, false]);
    expect(rate.allow("2.2.2.2")).toBe(true);
    t = 60_000;
    expect(rate.allow("1.1.1.1")).toBe(true);
  });
});
