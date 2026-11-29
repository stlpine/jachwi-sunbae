import { findApproximate, normalize } from "./text.ts";

export type BBox = [number, number, number, number];

// One OCR line. RapidOCR is not wired up yet; this is the shape the checks expect.
export type OcrLine = { text: string; page: number; bbox?: BBox };

// The whole document as one normalized string, with a map back to source lines so a
// match can be turned into lines and a box on the photo.
export class OcrDocument {
  readonly lines: readonly OcrLine[];
  readonly text: string;
  readonly #lineAt: number[]; // normalized char offset -> line index

  constructor(lines: readonly OcrLine[]) {
    this.lines = lines;
    const parts: string[] = [];
    this.#lineAt = [];
    lines.forEach((line, i) => {
      const n = normalize(line.text);
      parts.push(n);
      for (let k = 0; k < n.length; k++) this.#lineAt.push(i);
    });
    this.text = parts.join("");
  }

  // Indexes of the lines a normalized [start, end) range touches.
  linesIn(start: number, end: number): number[] {
    const set = new Set<number>();
    for (let k = start; k < end; k++) {
      const i = this.#lineAt[k];
      if (i !== undefined) set.add(i);
    }
    return [...set].sort((a, b) => a - b);
  }

  // Union of the boxes of those lines when they are on one page; null otherwise.
  bboxOf(lineIndexes: number[]): BBox | null {
    const lines = lineIndexes.map((i) => this.lines[i]).filter((l) => l !== undefined);
    const boxes = lines.flatMap((l) => (l.bbox ? [l.bbox] : []));
    if (boxes.length === 0 || boxes.length !== lines.length) return null;
    if (new Set(lines.map((l) => l.page)).size > 1) return null;
    return [
      Math.min(...boxes.map((b) => b[0])),
      Math.min(...boxes.map((b) => b[1])),
      Math.max(...boxes.map((b) => b[2])),
      Math.max(...boxes.map((b) => b[3])),
    ];
  }
}

export type QuoteResult =
  | { status: "found" | "close"; similarity: number; lines: number[]; bbox: BBox | null }
  | { status: "missing"; similarity: number };

// Thresholds on normalized-text similarity. "close" allows OCR misreads; below it
// the quote is probably not in the contract (SPEC 8.3 인용 문장 실재).
export const QUOTE_FOUND = 0.9;
export const QUOTE_CLOSE = 0.75;

// Does an item's source_clause actually appear in the contract?
export function locateQuote(doc: OcrDocument, quote: string): QuoteResult {
  const needle = normalize(quote);
  const match = findApproximate(doc.text, needle);
  if (match.similarity < QUOTE_CLOSE) return { status: "missing", similarity: match.similarity };
  const lines = doc.linesIn(match.start, match.end);
  return {
    status: match.similarity >= QUOTE_FOUND ? "found" : "close",
    similarity: match.similarity,
    lines,
    bbox: doc.bboxOf(lines),
  };
}

// OCR lines that no clause accounts for (SPEC 8.3 빠진 조항). Short lines (page
// numbers, stray marks) are ignored. The caller decides which of these need another
// LLM pass; headers and signature blocks are expected to show up here.
export function findUncoveredLines(
  doc: OcrDocument,
  clauseTexts: readonly string[],
  { minLength = 8, threshold = QUOTE_FOUND } = {},
): number[] {
  const covered = clauseTexts.map(normalize).join("\n");
  const uncovered: number[] = [];
  doc.lines.forEach((line, i) => {
    const n = normalize(line.text);
    if (n.length < minLength) return;
    if (findApproximate(covered, n).similarity < threshold) uncovered.push(i);
  });
  return uncovered;
}
