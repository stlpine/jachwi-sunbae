import type { ChecklistItem, ClauseType } from "@jachwi/shared";
import { BASIS_IDS } from "@jachwi/shared/reference";
import { basisAllowed, typesAgree } from "./clause-types.ts";
import { locateQuote, type OcrDocument } from "./ocr.ts";

export type ItemIssue =
  | "quote_missing" // source_clause is not in the contract: drop the item
  | "quote_unsure" // only a loose match: show it, flagged for review
  | "unknown_basis" // cites an ID that is not in the reference data
  | "basis_out_of_scope" // cites a real ID that this clause type may not cite
  | "no_basis" // nothing valid left to cite
  | "type_disagreement"; // the LLM's type and the keyword rules disagree

export type ValidatedItem = {
  item: ChecklistItem; // basis trimmed, signal possibly lowered, bbox filled in
  issues: ItemIssue[];
  drop: boolean;
  needsReview: boolean;
  page: number | null; // page of the quoted sentence
};

// Any of these means the item's claim is not backed up, so it becomes 🟡 "확인해 봐요"
// with a suggestion to ask an expert (SPEC 7.3, 8.3).
const LOWERS_SIGNAL: ReadonlySet<ItemIssue> = new Set([
  "unknown_basis",
  "basis_out_of_scope",
  "no_basis",
  "type_disagreement",
]);

export function validateItem(
  item: ChecklistItem,
  { doc, clauseType, clauseText }: { doc: OcrDocument; clauseType: ClauseType; clauseText: string },
): ValidatedItem {
  const issues: ItemIssue[] = [];

  const quote = locateQuote(doc, item.source_clause);
  if (quote.status === "missing") issues.push("quote_missing");
  if (quote.status === "close") issues.push("quote_unsure");

  const known = item.basis.filter((id) => BASIS_IDS.has(id));
  const inScope = known.filter((id) => basisAllowed(clauseType, id));
  if (known.length < item.basis.length) issues.push("unknown_basis");
  if (inScope.length < known.length) issues.push("basis_out_of_scope");
  if (inScope.length === 0) issues.push("no_basis");

  if (!typesAgree(clauseType, clauseText)) issues.push("type_disagreement");

  const lower = issues.some((i) => LOWERS_SIGNAL.has(i));
  return {
    item: {
      ...item,
      basis: inScope,
      signal: lower ? "yellow" : item.signal,
      bbox: quote.status === "missing" ? item.bbox : (quote.bbox ?? item.bbox),
    },
    issues,
    drop: quote.status === "missing",
    needsReview: quote.status === "close",
    page: quote.status === "missing" ? null : (doc.lines[quote.lines[0] ?? -1]?.page ?? null),
  };
}
