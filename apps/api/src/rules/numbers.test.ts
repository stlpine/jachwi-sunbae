import { describe, expect, it } from "vitest";
import { buildContract, DEFAULT_AMOUNT_TABLE } from "../fixtures/sample-contract.ts";
import { crossCheckNumbers, extractNumbers, parseKoreanDate, parseKoreanMoney } from "./numbers.ts";
import { OcrDocument } from "./ocr.ts";

describe("parseKoreanMoney", () => {
  it.each([
    ["금 일천만원정", 10_000_000],
    ["₩10,000,000", 10_000_000],
    ["1억 2천만원", 120_000_000],
    ["1천500만원", 15_000_000],
    ["50만 원", 500_000],
    ["오십만원", 500_000],
    ["삼억오천만원", 350_000_000],
    ["700,000원", 700_000],
  ])("%s -> %d", (text, won) => {
    expect(parseKoreanMoney(text)).toBe(won);
  });

  it("rejects text that is not an amount", () => {
    expect(parseKoreanMoney("매월")).toBeNull();
    expect(parseKoreanMoney("원정")).toBeNull();
  });
});

describe("parseKoreanDate", () => {
  it.each([
    ["2026년 2월 27일", "2026-02-27"],
    ["2026. 3. 2.", "2026-03-02"],
    ["26.3.2", "2026-03-02"],
  ])("%s -> %s", (text, iso) => {
    expect(parseKoreanDate(text)).toBe(iso);
  });

  it("rejects impossible dates", () => {
    expect(parseKoreanDate("2026년 2월 30일")).toBeNull();
  });
});

describe("extractNumbers", () => {
  it("reads the standard amount table and lease dates", () => {
    const result = extractNumbers(new OcrDocument(buildContract().lines));
    expect(result).toEqual({
      deposit: 10_000_000,
      downPayment: 1_000_000,
      balance: 9_000_000,
      balanceDate: "2026-02-27",
      monthlyRent: 500_000,
      handoverDate: "2026-02-27",
      leaseEndDate: "2028-02-26",
      amountConflicts: [],
    });
  });

  it("flags a written amount that disagrees with its ₩ figure", () => {
    const table = [...DEFAULT_AMOUNT_TABLE];
    table[0] = "보증금 금 일천만원정(₩1,000,000)";
    const result = extractNumbers(new OcrDocument(buildContract({ amountTable: table }).lines));
    expect(result.deposit).toBe(1_000_000); // the ₩ figure wins; the user confirms
    expect(result.amountConflicts).toEqual(["deposit"]);
  });
});

describe("crossCheckNumbers", () => {
  it("labels each field", () => {
    const ocr = { deposit: 10_000_000, monthlyRent: 500_000, amountConflicts: [] };
    const checks = crossCheckNumbers(
      { deposit: 10_000_000, monthlyRent: 550_000, balance: 9_000_000 },
      ocr,
    );
    expect(checks).toEqual([
      { field: "deposit", llm: 10_000_000, ocr: 10_000_000, status: "match" },
      { field: "balance", llm: 9_000_000, ocr: null, status: "unchecked" },
      { field: "monthlyRent", llm: 550_000, ocr: 500_000, status: "mismatch" },
    ]);
  });
});
