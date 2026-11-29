import { describe, expect, it } from "vitest";
import { buildContract } from "../fixtures/sample-contract.ts";
import { findUncoveredLines, locateQuote, OcrDocument } from "./ocr.ts";
import { findApproximate, normalize, similarity } from "./text.ts";

describe("text helpers", () => {
  it("normalizes spacing, middle dots, and full-width forms", () => {
    expect(normalize("사용ㆍ수익 할 수 있는 ＡＢ")).toBe("사용·수익할수있는AB");
  });

  it("scores similarity between 0 and 1", () => {
    expect(similarity("임대인", "임대인")).toBe(1);
    expect(similarity("임대인", "임차인")).toBeCloseTo(2 / 3);
    expect(similarity("", "")).toBe(1);
  });

  it("finds an approximate substring and where it is", () => {
    const hay = "제9조계약의종료임대차계약이종료된경우에임차인은";
    const exact = findApproximate(hay, "임대차계약이종료된");
    expect(hay.slice(exact.start, exact.end)).toBe("임대차계약이종료된");
    expect(exact.similarity).toBe(1);
    expect(findApproximate(hay, "임대차게약이종료된").similarity).toBeCloseTo(8 / 9);
  });
});

describe("locateQuote", () => {
  const doc = new OcrDocument(buildContract().lines);

  it("finds a quote that spans wrapped lines and returns its box", () => {
    const result = locateQuote(
      doc,
      "시설물의 노후화나 통상 생길 수 있는 파손 등은 임차인의 원상복구의무에 포함되지 아니한다.",
    );
    expect(result.status).toBe("found");
    if (result.status === "missing") return;
    expect(result.lines.length).toBeGreaterThan(1);
    expect(result.bbox).not.toBeNull();
  });

  it("calls a quote with OCR-sized differences close, not missing", () => {
    const result = locateQuote(doc, "임차인은 계약종료 시 공과금과 관리비를 정산히여야 한다 계약");
    expect(["found", "close"]).toContain(result.status);
  });

  it("reports a sentence that is not in the contract as missing", () => {
    expect(locateQuote(doc, "퇴실 시 청소비 30만원은 임차인이 부담한다.").status).toBe("missing");
  });
});

describe("findUncoveredLines", () => {
  it("flags header lines but not clause text", () => {
    const { lines, clauses } = buildContract();
    const doc = new OcrDocument(lines);
    const uncovered = findUncoveredLines(
      doc,
      clauses.map((c) => c.text),
    ).map((i) => lines[i]?.text);
    expect(uncovered.some((t) => t?.startsWith("주택임대차표준계약서"))).toBe(true);
    expect(uncovered.some((t) => t?.includes("원상복구의무"))).toBe(false);
  });

  it("flags a clause the LLM skipped", () => {
    const { lines, clauses } = buildContract();
    const doc = new OcrDocument(lines);
    const withoutNine = clauses.filter((c) => c.id !== "std-9").map((c) => c.text);
    const uncovered = findUncoveredLines(doc, withoutNine).map((i) => lines[i]?.text ?? "");
    expect(uncovered.some((t) => t.includes("원상복구의무"))).toBe(true);
  });
});
