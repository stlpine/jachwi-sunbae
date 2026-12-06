import { describe, expect, it } from "vitest";
import type { BBox } from "../rules/ocr.ts";
import { findPii, maskRegions } from "./pii.ts";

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
        "소유자 홍길동 900101-*******", // 등기부 stars the whole back half
        "소유자 홍길동 900101-*", // ... which OCR may shorten
      ),
    ).toEqual([
      [0, "resident_number"],
      [1, "resident_number"],
      [2, "phone"],
      [3, "phone"],
      [4, "account"],
      [5, "resident_number"],
      [6, "resident_number"],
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

describe("maskRegions", () => {
  it("pads each hit's box", () => {
    const lines = [{ text: "010-1234-5678", page: 2, bbox: [100, 200, 300, 240] as BBox }];
    expect(maskRegions(lines, findPii(lines))).toEqual([{ page: 2, bbox: [90, 200, 310, 240] }]);
  });

  it("masks the row of a fill-in label to the right edge", () => {
    // The signature table: printed labels, handwritten values OCR did not read.
    const lines = [
      { text: "주민등록번호", page: 3, bbox: [113, 349, 237, 377] as BBox },
      { text: "전 화", page: 3, bbox: [600, 349, 640, 377] as BBox },
      { text: "성명", page: 3, bbox: [864, 349, 923, 377] as BBox },
    ];
    expect(maskRegions(lines, [])).toEqual([
      { page: 3, bbox: [113, 335, 1e6, 419] },
      { page: 3, bbox: [600, 335, 1e6, 419] },
    ]);
  });

  it("reaches the value written under a label, and reads past a bracketed note", () => {
    // 신고필증: "생년월일(법인·고유번호)" with the number on the next line.
    const lines = [
      { text: "생년월일(법인·고유번호)", page: 1, bbox: [536, 120, 728, 140] as BBox },
    ];
    expect(maskRegions(lines, [])).toEqual([{ page: 1, bbox: [536, 110, 1e6, 170] }]);
  });

  it("masks the parties' block under the 확인·설명서 receipt sentence", () => {
    const text = "따른 손해배상책임 보장 증명서류(사본 또는 전자문서)를 수령합니다.";
    const lines = [{ text, page: 5, bbox: [120, 625, 560, 641] as BBox }];
    expect(maskRegions(lines, [])).toEqual([{ page: 5, bbox: [0, 645, 1e6, 1e6] }]);
  });

  it("masks everything below the signature sentence, but not the sentence", () => {
    const lines = [
      {
        text: "본 계약을 증명하기 위하여 계약당사자가 이의없음을 확인하고 각자 서명 또는 날인한다",
        page: 1,
        bbox: [98, 821, 559, 843] as BBox,
      },
    ];
    expect(maskRegions(lines, [])).toEqual([{ page: 1, bbox: [0, 848.5, 1e6, 1e6] }]);
  });

  it("finds the signature sentence through an OCR misreading", () => {
    const text = "본계약을 중영하기 위하여 계약 당사자가 이의 없음을 확인하고 각각서명·남인한다";
    const regions = maskRegions([{ text, page: 1, bbox: [59, 854, 600, 874] }], []);
    expect(regions).toHaveLength(1);
  });

  it("masks account and emergency-contact lines of any length", () => {
    const lines = [
      { text: "* 보증금및 월세 입금계좌 : 농협", page: 1, bbox: [115, 781, 400, 801] as BBox },
      // The number is handwritten, so OCR reads only the label.
      { text: "***임차인비상연락망 : (母", page: 1, bbox: [102, 907, 266, 928] as BBox },
    ];
    expect(maskRegions(lines, [])).toEqual([
      { page: 1, bbox: [115, 781, 1e6, 801] },
      { page: 1, bbox: [102, 907, 1e6, 928] },
    ]);
  });

  it("leaves sentences that mention a label word alone", () => {
    const lines = [
      {
        text: "임차인은 주민등록(전입신고)과 확정일자를 받기로 하고 전화로 알린다",
        page: 1,
        bbox: [0, 0, 900, 30] as BBox,
      },
    ];
    expect(maskRegions(lines, [])).toEqual([]);
  });

  it("refuses a hit it cannot place", () => {
    const lines = [{ text: "전화 010-1234-5678", page: 1 }];
    expect(() => maskRegions(lines, findPii(lines))).toThrow(/no position/);
  });
});
