import type { Signal, Stage } from "@jachwi/shared";
import { BASIS_IDS, type ContractBlank } from "@jachwi/shared/reference";
import { type MissingContext, missingQuestions } from "./clause-types.ts";
import type { MoneyField } from "./numbers.ts";

// Checklist items that come from rules alone, with no LLM wording.
export type RuleItem = {
  id: string;
  stage: Stage;
  signal: Signal;
  task: string;
  why: string;
  basis: string[];
  blankIds: string[]; // contract fields the item is about, for highlighting
};

// 이 after a final consonant, 가 after a vowel: 보증금이, 월세가.
export function subjectParticle(word: string): "이" | "가" {
  const code = (word.at(-1) ?? "").charCodeAt(0) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 !== 0 ? "이" : "가";
}

// "관리비 총액 (정액인 경우)" -> "관리비 총액"
const shortLabel = (label: string) => label.replace(/\s*\([^)]*\)\s*$/, "");

export function emptyBlankItems(blanks: readonly ContractBlank[]): RuleItem[] {
  return blanks.map((b) => ({
    id: `blank-${b.id}`,
    stage: "before_signing",
    signal: "yellow",
    task: `계약서의 "${shortLabel(b.label)}" 칸을 채워 달라고 말해 보세요.`,
    why: "빈칸으로 두고 서명하면 나중에 다른 내용이 적힐 수 있어요.",
    basis: BASIS_IDS.has(b.section) ? [b.section] : [],
    blankIds: [b.id],
  }));
}

export function missingContentItems(ctx: MissingContext): RuleItem[] {
  return missingQuestions(ctx).map((q) => ({
    id: `missing-${q.id}`,
    stage: "before_signing",
    signal: "yellow",
    task: `중개사님께 이렇게 물어보세요: "${q.question}"`,
    why: q.why,
    basis: [],
    blankIds: [],
  }));
}

const MONEY_LABELS: Record<MoneyField, string> = {
  deposit: "보증금",
  downPayment: "계약금",
  interimPayment: "중도금",
  balance: "잔금",
  monthlyRent: "월세",
};

// The written-out amount and the ₩ figure disagree on the contract itself.
export function amountConflictItems(fields: readonly MoneyField[]): RuleItem[] {
  return fields.map((field) => ({
    id: `amount-conflict-${field}`,
    stage: "before_signing",
    signal: "red",
    task: `${MONEY_LABELS[field]} 금액을 한글과 숫자가 같게 고쳐 달라고 말해 보세요.`,
    why: `계약서에 ${MONEY_LABELS[field]}${subjectParticle(MONEY_LABELS[field])} 한글과 숫자로 다르게 적혀 있어요. 나중에 어느 금액이 맞는지 다툴 수 있어요.`,
    basis: ["std-1"],
    blankIds: [],
  }));
}

// Standard special terms whose removal is worth raising. std-special-1 stops the
// landlord from taking out a mortgage before the tenant's 전입신고 takes effect.
// Only a standard-form contract had it to begin with, so only there is it "다시".
export function removedSpecialTermItems(
  missing: readonly string[],
  standardBased: boolean,
): RuleItem[] {
  if (!missing.includes("std-special-1")) return [];
  return [
    {
      id: "removed-std-special-1",
      stage: "before_signing",
      signal: "yellow",
      task: `표준계약서에 있는 전입신고 날짜 특약을 ${standardBased ? "다시 " : ""}넣어 달라고 말해 보세요.`,
      why: "이 특약이 있으면 내가 전입신고를 마칠 때까지 집주인이 집을 담보로 빚을 내지 못해요. 지금 계약서에는 빠져 있어요.",
      basis: ["std-special-1", "hlpa-3-1"],
      blankIds: [],
    },
  ];
}
