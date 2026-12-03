import type { BBox, OcrLine } from "../rules/ocr.ts";

// Personal data to hide before anything leaves the server (SPEC 8.2 개인정보 가리기,
// 8.3 개인정보): 주민등록번호, phone numbers, and bank account numbers.

export type PiiKind = "resident_number" | "phone" | "account";
export type PiiHit = { kind: PiiKind; line: number; page: number; bbox: BBox | null };

const PATTERNS: [PiiKind, RegExp][] = [
  // 900101-1234567, with OCR spacing; the back half is often partly masked already.
  ["resident_number", /\d{6}\s*-\s*[1-8][\d*]{6}/],
  // Mobile and landline: 010-1234-5678, 02-123-4567, 010 1234 5678.
  ["phone", /(?<!\d)0(1[016789]|[2-6]\d?)[-\s.)]*\d{3,4}[-\s.]*\d{4}(?!\d)/],
  // Account numbers: digit groups joined by hyphens, 10 to 16 digits in all.
  ["account", /(?<![\d-])\d{2,6}(-\d{2,8}){2,4}(?![\d-])/],
];

const digitCount = (s: string) => s.replace(/\D/g, "").length;

export function findPii(lines: readonly OcrLine[]): PiiHit[] {
  const hits: PiiHit[] = [];
  lines.forEach((line, i) => {
    for (const [kind, pattern] of PATTERNS) {
      const m = line.text.match(pattern);
      if (!m) continue;
      if (kind === "account" && (digitCount(m[0]) < 10 || digitCount(m[0]) > 16)) continue;
      hits.push({ kind, line: i, page: line.page, bbox: line.bbox ?? null });
      break; // one hit masks the whole line
    }
  });
  return hits;
}

export type MaskRegion = { page: number; bbox: BBox };

// Fill-in labels. Their values are often handwritten, which OCR misses, so the whole
// row to the right of the label is masked, not just the text OCR found.
const FIELD_LABEL = /주민등록번호|주민번호|전화|연락처|휴대폰|핸드폰/;
const LABEL_MAX_CHARS = 8; // longer lines are sentences that mention the word
// Account lines sit in 특약 as sentences ("보증금 입금계좌: 농협 ..."), so length doesn't matter.
const ACCOUNT_LINE = /계좌|예금주/;
// "본 계약을 증명하기 위하여 ... 이의 없음을 확인하고 ... 서명·날인한다" opens the
// parties' block on every form seen so far. Below it is only addresses, ID numbers,
// phones, and names. Two phrases, since OCR misreads one now and then (증명 as 중영).
const SIGNATURE_INTRO = /증명하기위하여|이의없음을확인/;
// The redactor clips to the image, so "to the edge" can overshoot.
const FAR = 1e6;

const height = (b: BBox) => b[3] - b[1];

export function maskRegions(lines: readonly OcrLine[], hits: readonly PiiHit[]): MaskRegion[] {
  const regions: MaskRegion[] = hits.map((hit) => {
    // Fail closed: a hit we cannot place on the image must not go out unmasked.
    if (!hit.bbox) throw new Error(`personal data on line ${hit.line} has no position`);
    // The detector's boxes already reach past the glyphs; padding up or down would
    // cover the neighboring line, which may be a clause the LLM needs to read.
    const pad = height(hit.bbox) * 0.25;
    const [x0, y0, x1, y1] = hit.bbox;
    return { page: hit.page, bbox: [x0 - pad, y0, x1 + pad, y1] };
  });
  for (const line of lines) {
    if (!line.bbox) continue;
    const text = line.text.replace(/\s+/g, "");
    const [x0, y0, , y1] = line.bbox;
    const h = height(line.bbox);
    if (SIGNATURE_INTRO.test(text)) {
      // Keep the sentence itself: it carries the contract date.
      regions.push({ page: line.page, bbox: [0, y1 + h * 0.25, FAR, FAR] });
    } else if (ACCOUNT_LINE.test(text)) {
      regions.push({ page: line.page, bbox: [x0, y0, FAR, y1] });
    } else if (text.length <= LABEL_MAX_CHARS && FIELD_LABEL.test(text)) {
      // Handwritten values run taller than the printed label.
      regions.push({ page: line.page, bbox: [x0, y0 - h * 0.5, FAR, y1 + h * 0.5] });
    }
  }
  return regions;
}
