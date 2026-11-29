import type { AnalysisItem } from "@jachwi/shared";
import { describe, expect, it } from "vitest";
import { byStage, formatDate, formatValue } from "./format.ts";

describe("formatValue", () => {
  it("formats money, dates, and missing values", () => {
    expect(formatValue("deposit", 10_000_000)).toBe("1,000만 원");
    expect(formatValue("monthlyRent", 550_000)).toBe("55만 원");
    expect(formatValue("handoverDate", "2026-02-27")).toBe("2026년 2월 27일");
    expect(formatValue("deposit", null)).toBe("-");
  });

  it("leaves text that isn't an ISO date alone", () => {
    expect(formatDate("곧")).toBe("곧");
  });
});

describe("byStage", () => {
  it("groups items by stage and keeps their order", () => {
    const item = (id: string, stage: AnalysisItem["stage"]) => ({ id, stage }) as AnalysisItem;
    const groups = byStage([
      item("a", "move_in_day"),
      item("b", "before_signing"),
      item("c", "move_in_day"),
    ]);
    expect(groups.before_signing.map((i) => i.id)).toEqual(["b"]);
    expect(groups.balance_day).toEqual([]);
    expect(groups.move_in_day.map((i) => i.id)).toEqual(["a", "c"]);
  });
});
