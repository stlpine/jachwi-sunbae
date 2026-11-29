import { describe, expect, it } from "vitest";
import { findPii } from "./pii.ts";

const kinds = (...texts: string[]) =>
  findPii(texts.map((text) => ({ text, page: 1 }))).map((h) => [h.line, h.kind]);

describe("findPii", () => {
  it("finds resident numbers, phone numbers, and accounts", () => {
    expect(
      kinds(
        "주민등록번호 900101-1234567",
        "주민등록번호 900101 - 2******",
        "전화 010-1234-5678",
        "연락처 02)123-4567",
        "입금계좌: 신한 110-123-456789",
      ),
    ).toEqual([
      [0, "resident_number"],
      [1, "resident_number"],
      [2, "phone"],
      [3, "phone"],
      [4, "account"],
    ]);
  });

  it("leaves amounts, dates, and clause text alone", () => {
    expect(
      kinds(
        "보증금 금 일천만원정(₩10,000,000)",
        "잔 금 금 구백만원정(₩9,000,000)은 2026년 2월 27일에 지불한다",
        "계약기간 2026-02-27 ~ 2028-02-26",
        "임차인은 임대인의 동의 없이 임차주택의 구조변경 및 전대나",
      ),
    ).toEqual([]);
  });
});
