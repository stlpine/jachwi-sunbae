import type { ParsedClause } from "@jachwi/shared";
import { STANDARD_CONTRACT } from "@jachwi/shared/reference";
import { bigramDice, blankInsensitive, normalize, similarity } from "./text.ts";

// Compares a contract with the 표준계약서 (SPEC 7.2, 8.3 표준 문구 대조). The result is
// decided by code, not the LLM: if the LLM calls a clause unchanged but the wording
// differs, this says "changed".

type StandardText = { id: string; key: string };

// "제4조(임차주택의 사용·관리·수선)" and ①② markers carry no meaning for the comparison.
const HEADING = /^제\d+조(의\d+)?\([^)]*\)/;
const stripMarkers = (t: string) => t.replace(HEADING, "").replace(/[①-⑳]/g, "");
const keyOf = (t: string) => blankInsensitive(stripMarkers(t));

const STANDARD_TEXTS: StandardText[] = [
  ...STANDARD_CONTRACT.clauses.map((c) => ({
    id: c.id,
    key: keyOf(c.paragraphs.map((p) => p.text).join("")),
  })),
  ...STANDARD_CONTRACT.specialTerms.map((t) => ({ id: t.id, key: keyOf(t.text) })),
];

export type ClauseStatus = "unchanged" | "changed" | "added";

export type ClauseComparison = {
  clauseId: string;
  status: ClauseStatus;
  standardId: string | null; // the closest standard clause or special term
  similarity: number;
};

export type StandardDiff = {
  // Most of the standard clauses are present, so the 표준 경로 applies (SPEC 8.2).
  standardBased: boolean;
  clauses: ClauseComparison[];
  // Standard clauses and special terms nothing in the contract matched. A removed
  // std-special-1 (전입신고 protection) is worth flagging.
  missing: string[];
};

// Similarity cut-offs on blank-insensitive text. Unchanged allows a few OCR misreads.
export const UNCHANGED = 0.95;
export const CHANGED = 0.6;
const STANDARD_BASED_SHARE = 0.6;

function bestStandard(key: string): { id: string; similarity: number } | null {
  // Score the few closest candidates by bigrams first; Levenshtein is quadratic.
  const candidates = STANDARD_TEXTS.map((s) => ({ s, dice: bigramDice(key, s.key) }))
    .sort((a, b) => b.dice - a.dice)
    .slice(0, 3);
  let best: { id: string; similarity: number } | null = null;
  for (const { s } of candidates) {
    const score = similarity(key, s.key);
    if (!best || score > best.similarity) best = { id: s.id, similarity: score };
  }
  return best;
}

// A heading such as "제4조(임차주택의 사용·관리·수선)" names the standard clause even
// when the body was rewritten beyond recognition.
const TITLE = /^제\d+조(?:의\d+)?\(([^)]*)\)/;
const TITLES = STANDARD_CONTRACT.clauses.map((c) => ({ id: c.id, title: normalize(c.title) }));

function standardByHeading(text: string): string | null {
  const title = normalize(text).match(TITLE)?.[1];
  if (!title) return null;
  const best = TITLES.map((t) => ({ id: t.id, score: similarity(title, t.title) })).sort(
    (a, b) => b.score - a.score,
  )[0];
  return best && best.score >= 0.8 ? best.id : null;
}

export function compareToStandard(clauses: readonly ParsedClause[]): StandardDiff {
  const comparisons = clauses.map((clause): ClauseComparison => {
    const key = keyOf(clause.text);
    const headingId = standardByHeading(clause.text);
    const headingKey = STANDARD_TEXTS.find((s) => s.id === headingId)?.key;
    const best =
      headingId && headingKey !== undefined
        ? { id: headingId, similarity: similarity(key, headingKey) }
        : bestStandard(key);
    const score = best?.similarity ?? 0;
    const status: ClauseStatus =
      score >= UNCHANGED ? "unchanged" : headingId || score >= CHANGED ? "changed" : "added";
    return {
      clauseId: clause.id,
      status,
      standardId: status === "added" ? null : (best?.id ?? null),
      similarity: score,
    };
  });

  const matched = new Set(comparisons.flatMap((c) => (c.standardId ? [c.standardId] : [])));
  const clauseIds = STANDARD_CONTRACT.clauses.map((c) => c.id);
  const matchedClauses = clauseIds.filter((id) => matched.has(id)).length;
  return {
    standardBased: matchedClauses / clauseIds.length >= STANDARD_BASED_SHARE,
    clauses: comparisons,
    missing: STANDARD_TEXTS.map((s) => s.id).filter((id) => !matched.has(id)),
  };
}
