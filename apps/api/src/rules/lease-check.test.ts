import { describe, expect, it } from "vitest";
import { buildContract, DEMO_CONTRACT } from "../fixtures/sample-contract.ts";
import { leaseWordCount, looksLikeLease } from "./lease-check.ts";

const textOf = (lines: { text: string }[]) => lines.map((l) => l.text).join("\n");

describe("looksLikeLease", () => {
  it("accepts the standard form", () => {
    expect(looksLikeLease(textOf(buildContract(DEMO_CONTRACT).lines))).toBe(true);
  });

  it("accepts a 공인중개사협회 form, OCR spacing and all", () => {
    const text = [
      "부동산(오피스텔) 월세 계약서",
      "임대인과 임차인 쌍방은 아래 표시 부동산에 관하여 다음 계약 내용과 같이 임대차계약을 체결한다.",
      "보 증 금 금 삼천만원정",
      "[특약사항]",
    ].join("\n");
    expect(leaseWordCount(text)).toBeGreaterThanOrEqual(5);
  });

  it("refuses photos whose text has nothing to do with a lease", () => {
    expect(looksLikeLease("신촌역 2번 출구\n아메리카노 4,500원\n영업시간 09:00-22:00")).toBe(false);
    expect(looksLikeLease("")).toBe(false);
  });

  it("refuses a building register on its own", () => {
    const text = [
      "등기사항전부증명서(현재 유효사항) - 건물 -",
      "【갑구】(소유권에 관한 사항) 소유권보존",
      "【을구】(소유권 이외의 권리에 관한 사항) 기록사항 없음",
    ].join("\n");
    expect(looksLikeLease(text)).toBe(false);
  });

  it("counts 차임 and 월세 as one word", () => {
    expect(leaseWordCount("차임 월세")).toBe(1);
  });
});
