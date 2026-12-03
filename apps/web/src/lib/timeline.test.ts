import { describe, expect, it } from "vitest";
import { isIsoDate, phaseMoments, phaseOn, phaseStage, toIsoDate } from "./timeline.ts";

const dates = { balanceDate: "2027-02-20", handoverDate: "2027-02-27" };

describe("phaseOn", () => {
  it.each([
    ["2027-02-01", { name: "before_balance", days: 19 }],
    ["2027-02-20", { name: "balance_day", alsoMoveIn: false }],
    ["2027-02-22", { name: "before_move_in", days: 5 }],
    ["2027-02-27", { name: "move_in_day" }],
    ["2027-03-01", { name: "first_week", day: 2 }],
    ["2027-03-06", { name: "first_week", day: 7 }],
    ["2027-03-07", { name: "settled" }],
  ])("%s", (today, phase) => {
    expect(phaseOn(today, dates)).toEqual(phase);
  });

  it("treats one known date as both", () => {
    const same = { balanceDate: null, handoverDate: "2027-02-27" };
    expect(phaseOn("2027-02-27", same)).toEqual({ name: "balance_day", alsoMoveIn: true });
    expect(phaseMoments(phaseOn("2027-02-27", same))).toContain("move_in");
  });

  it("is unknown without dates", () => {
    const none = { balanceDate: null, handoverDate: null };
    expect(phaseOn("2027-02-27", none)).toEqual({ name: "unknown" });
    expect(phaseStage({ name: "unknown" })).toBe("before_signing");
  });

  it("crosses month and year ends", () => {
    expect(phaseOn("2026-12-30", { balanceDate: "2027-01-02", handoverDate: null })).toEqual({
      name: "before_balance",
      days: 3,
    });
  });
});

describe("dates", () => {
  it("formats the local date", () => {
    expect(toIsoDate(new Date(2027, 1, 5, 23, 59))).toBe("2027-02-05");
  });

  it("accepts only YYYY-MM-DD", () => {
    expect(isIsoDate("2027-02-27")).toBe(true);
    expect(isIsoDate("2월 27일")).toBe(false);
    expect(isIsoDate("")).toBe(false);
    expect(isIsoDate(null)).toBe(false);
  });
});
