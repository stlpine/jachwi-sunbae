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
