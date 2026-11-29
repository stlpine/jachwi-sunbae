import { describe, expect, it } from "vitest";
import { buildContract } from "../fixtures/sample-contract.ts";
import { compareToStandard } from "./standard-diff.ts";

const statusOf = (diff: ReturnType<typeof compareToStandard>, id: string) =>
  diff.clauses.find((c) => c.clauseId === id);

describe("compareToStandard", () => {
  it("finds a filled-in standard contract unchanged", () => {
    const diff = compareToStandard(buildContract().clauses);
    expect(diff.standardBased).toBe(true);
    expect(diff.missing).toEqual([]);
    for (const c of diff.clauses) expect(c, c.clauseId).toMatchObject({ status: "unchanged" });
    expect(statusOf(diff, "std-4")?.standardId).toBe("std-4");
  });

  it("marks a rewritten clause as changed and points at the original", () => {
    const { clauses } = buildContract({
      replace: { "std-4-3": "보일러 등 시설물의 고장 및 수리 비용은 임차인이 부담한다." },
    });
    expect(statusOf(compareToStandard(clauses), "std-4")).toMatchObject({
      status: "changed",
      standardId: "std-4",
    });
  });

  it("marks new special terms as added", () => {
    const { clauses } = buildContract({
      extraSpecialTerms: ["퇴실 시 청소비 30만원은 임차인이 부담한다.", "반려동물은 키울 수 없다."],
    });
    const diff = compareToStandard(clauses);
    expect(statusOf(diff, "extra-1")).toMatchObject({ status: "added", standardId: null });
    expect(statusOf(diff, "extra-2")).toMatchObject({ status: "added", standardId: null });
  });

  it("reports standard text the contract left out", () => {
    const diff = compareToStandard(buildContract({ drop: ["std-special-1", "std-9"] }).clauses);
    expect(diff.missing).toEqual(["std-9", "std-special-1"]);
  });

  it("tolerates a few OCR misreads", () => {
    const { clauses } = buildContract();
    const noisy = clauses.map((c) =>
      c.id === "std-9"
        ? { ...c, text: c.text.replace("반환하여야", "빈환하여야").replace("파손", "피손") }
        : c,
    );
    expect(statusOf(compareToStandard(noisy), "std-9")?.status).toBe("unchanged");
  });

  it("does not treat a landlord's own form as standard-based", () => {
    const diff = compareToStandard([
      { id: "a", kind: "clause", text: "임차인은 월세를 매달 1일까지 입금한다.", type: "other" },
      { id: "b", kind: "clause", text: "퇴실 시 청소비 20만원을 보증금에서 뺀다.", type: "other" },
      {
        id: "c",
        kind: "clause",
        text: "계약기간 중 나가면 다음 세입자를 직접 구한다.",
        type: "other",
      },
    ]);
    expect(diff.standardBased).toBe(false);
    expect(diff.clauses.every((c) => c.status === "added")).toBe(true);
  });
});
