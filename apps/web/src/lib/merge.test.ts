import type { AnalysisItem } from "@jachwi/shared";
import { describe, expect, it } from "vitest";
import { mergeByTask } from "./merge";

const item = (over: Partial<AnalysisItem>): AnalysisItem => ({
  id: "x",
  origin: "clause",
  stage: "before_signing",
  signal: "yellow",
  task: "할 일",
  why: "이유",
  sourceClause: "문장",
  basis: [],
  bbox: null,
  page: 1,
  needsReview: false,
  ...over,
});

describe("mergeByTask", () => {
  it("puts items with the same task in one stage on one card", () => {
    const merged = mergeByTask([
      item({ id: "std-9:a", task: "낡음 확인", basis: ["std-9"], why: "첫째" }),
      item({ id: "extra-3:a", task: "낡음 확인", basis: ["std-9", "civil-623"], why: "둘째" }),
      item({ id: "extra-4:b", task: "관리비 확인" }),
    ]);
    expect(merged.map((m) => m.ids)).toEqual([["std-9:a", "extra-3:a"], ["extra-4:b"]]);
    expect(merged[0]?.basis).toEqual(["std-9", "civil-623"]);
    expect(merged[0]?.items.map((i) => i.why)).toEqual(["첫째", "둘째"]);
  });

  it("keeps the same task apart in different stages", () => {
    const merged = mergeByTask([
      item({ id: "a", task: "사진 찍기", stage: "before_signing" }),
      item({ id: "b", task: "사진 찍기", stage: "move_in_day" }),
    ]);
    expect(merged).toHaveLength(2);
  });

  it("takes the strongest signal and any review note", () => {
    const [card] = mergeByTask([
      item({ id: "a", signal: "green" }),
      item({ id: "b", signal: "red", needsReview: true }),
    ]);
    expect(card).toMatchObject({ signal: "red", needsReview: true });
  });
});
