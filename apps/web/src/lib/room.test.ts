import type { Analysis, AnalysisItem, Defect } from "@jachwi/shared";
import { describe, expect, it } from "vitest";
import { defectMessage } from "@/copy";
import { checkedSteps, roomItemId, sourceFor, splitDefects, stepsFor } from "./room.ts";

const item = (id: string, sourceClause: string | null = null): AnalysisItem => ({
  id,
  origin: "clause",
  stage: "move_in_day",
  signal: "yellow",
  task: "할 일이에요.",
  why: "이유예요.",
  sourceClause,
  basis: [],
  bbox: null,
  page: null,
  needsReview: false,
});
const analysis = (items: AnalysisItem[]): Analysis => ({
  sample: false,
  standardBased: true,
  differences: { changed: 0, added: 0, missing: [] },
  values: [],
  monthlyCost: null,
  items,
  uncoveredLines: 0,
});
const defect = (stepId: string, text: string, urgent: boolean): Defect => ({
  id: text,
  stepId,
  text,
  urgent,
  createdAt: "2027-02-27T00:00:00Z",
});

describe("stepsFor", () => {
  it("adds option and cleaning checks only when the contract has those clauses", () => {
    const plain = stepsFor(analysis([])).map((s) => s.id);
    expect(plain).not.toContain("options");
    expect(plain).not.toContain("cleaning");
    expect(plain).toContain("meters");
    const withClauses = stepsFor(
      analysis([
        item("sp-1:options-check", "옵션: 에어컨, 세탁기"),
        item("sp-2:cleaning-fee-photo"),
      ]),
    );
    expect(withClauses.map((s) => s.id)).toEqual(expect.arrayContaining(["options", "cleaning"]));
    const options = withClauses.find((s) => s.id === "options");
    expect(
      options && sourceFor(analysis([item("sp-1:options-check", "옵션: 에어컨")]), options),
    ).toBe("옵션: 에어컨");
  });
});

describe("progress and defects", () => {
  const steps = stepsFor(analysis([]));

  it("counts checked steps", () => {
    const done = new Map([
      [roomItemId("water"), "t"],
      [roomItemId("walls"), "t"],
      ["basic-meters", "t"],
    ]);
    expect(checkedSteps(steps, done)).toBe(2);
  });

  it("splits urgent defects and writes the landlord message", () => {
    const { urgent, other } = splitDefects(steps, [
      defect("boiler", "난방이 안 돼요", true),
      defect("walls", "못 자국이 있어요", false),
    ]);
    expect(urgent).toEqual(["보일러: 난방이 안 돼요"]);
    expect(other).toEqual(["벽·바닥: 못 자국이 있어요"]);
    expect(defectMessage({ date: "2027년 2월 27일", urgent, other, photoCount: 12 })).toBe(
      [
        "안녕하세요. 2027년 2월 27일에 입주하면서 방 상태를 확인했어요.",
        "",
        "바로 고쳐 주셨으면 하는 곳",
        "- 보일러: 난방이 안 돼요",
        "",
        "입주 전부터 있던 곳",
        "- 벽·바닥: 못 자국이 있어요",
        "",
        "사진 12장을 찍어 두었어요. 확인 부탁드려요.",
      ].join("\n"),
    );
  });
});
