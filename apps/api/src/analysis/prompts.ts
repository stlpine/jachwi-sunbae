import type { ToneIssue } from "@jachwi/shared";
import { ClauseType, PLAIN_WORDS } from "@jachwi/shared";
import { describeBasis, STANDARD_CONTRACT } from "@jachwi/shared/reference";
import type { ItemTemplate } from "../rules/clause-types.ts";

// System prompts for each LLM step. Written in English for the model; everything the
// user reads must come back in Korean 해요체 (SPEC 5). These have not been tried
// against a real model yet; expect to tune them once an API key is available.

const TYPE_HINTS: Record<ClauseType, string> = {
  deposit_payment: "보증금, 계약금, 중도금, 잔금, 월세 지급",
  maintenance_fee: "관리비, 공과금",
  repairs: "수리, 수선, 고장, 보일러, 하자",
  restoration: "원상복구, 원상회복",
  cleaning_fee: "청소비, 퇴실 청소",
  options: "옵션 가전, 붙박이 시설",
  early_termination: "중도해지, 만기 전 퇴실, 새 세입자 구하기",
  renewal: "갱신, 재계약, 묵시적 갱신, 만기 전 통보, 자동 연장",
  rent_arrears: "월세 연체, 연체 시 계약 해지, 강제 퇴실",
  rent_change: "월세·보증금 증액",
  move_in_report: "전입신고, 주민등록, 확정일자",
  mortgage: "근저당, 담보권 설정",
  pets: "반려동물",
  brokerage: "중개보수",
  other: "anything else",
};

export function readingPrompt(): string {
  const blanks = STANDARD_CONTRACT.blanks
    .map((b) => `- ${b.id}: ${b.label}${b.options ? ` (one of: ${b.options.join(" / ")})` : ""}`)
    .join("\n");
  const types = ClauseType.options.map((t) => `- ${t}: ${TYPE_HINTS[t]}`).join("\n");
  return `You read photos of a Korean residential lease (주택임대차계약서). Personal data has been painted over; never guess it.

Renters often photograph everything they were handed at signing, so some photos may be other papers: 주택 임대차 계약 신고필증, 등기사항전부증명서 (등기부), 중개대상물 확인·설명서, receipts. Read values and clauses only from the lease contract itself and skip the other papers, even where they repeat its amounts or list conditions.

Return three things:

1. leaseType: monthly_with_deposit (보증금 있는 월세), jeonse (전세), monthly (월세), or null if unclear.

2. values: one entry per field below, using these blankIds. Copy what is written, including handwriting. Write money as digits in won (10000000) and dates as YYYY-MM-DD. Use null for a field that is empty on the page or absent from this form.
${blanks}

3. clauses: every numbered clause (제N조, including its heading) and every special term (특약, one entry per bullet or sentence group), in page order. Copy the text exactly as printed or handwritten; do not fix wording. kind is "clause" or "special_term". id: "c1", "c2", ... in order. type is one of:
${types}`;
}

const WRITING_RULES = `Writing rules for every Korean sentence you write (SPEC 5.1):
1. 해요체 only ("~해요", "~세요").
2. Easy word first, legal term in parentheses at most: "세입자(임차인)".
3. One piece of information per sentence; keep sentences under 40 characters.
4. Put numbers in the reader's terms: "보증금 1,000만 원 중 최대 30만 원".
5. No alarm words. Give the reason and what to do.
6. Never judge whether a clause is legal or valid, not even hedged: no "불법", "무효", "효력이 없을 수 있어요", "법에 맞지 않을 수 있어요". You may say what a cited basis says ("법에서는 월세가 두 달 치 밀리면 계약을 끝낼 수 있게 해요"). Otherwise say why the clause costs the reader and what to do.
7. End with something the reader can do.
8. Never blame the reader.
9. Active, positive phrasing.
10. Write natural spoken Korean, the way a kind older student would say it to a first-time renter. No translated or made-up phrasing: write "집주인분께 알려 주세요", not "더 알려 두세요"; "물어 줘야 할 수 있어요", not "변상 요구를 받을 수 있어요".
11. Put a space before helper verbs: "찍어 두세요", "적어 두면", "확인해 보세요".
12. The task is shown right above as the title. Do not repeat it; give only the reason, in at most two sentences.`;

function plainWordList(): string {
  return PLAIN_WORDS.map((w) => `- ${w.term} → ${w.plain}`).join("\n");
}

export type DetailRequest = {
  clauseId: string;
  clauseText: string;
  templates: Pick<ItemTemplate, "id" | "stage" | "task">[];
  basisIds: string[];
};

export function detailsPrompt(requests: readonly DetailRequest[]): string {
  const ids = [...new Set(requests.flatMap((r) => r.basisIds))];
  const catalog = ids
    .map((id) => {
      const b = describeBasis(id);
      return b ? `[${id}] ${b.title}\n${b.text}` : null;
    })
    .filter(Boolean)
    .join("\n\n");
  return `You help a first-time renter in Korea understand their lease. For each clause in the user message, a fixed checklist task is already chosen (templates). For every clause and template pair, return:

- why: 1 to 3 Korean sentences explaining what this clause means for the renter and why the task matters, using the amounts and dates in the clause.
- sourceClause: the exact sentence from the clause text that the task is about. Copy it character for character.
- basis: IDs from the catalog below that support the task. Use only IDs listed for that clause; return [] if none fits.

Do not change the task wording and do not add items. This is information to help understand the contract, not legal advice.

${WRITING_RULES}

Plain words to use (term → plain word):
${plainWordList()}

Basis catalog:
${catalog}`;
}

export function rewritePrompt(): string {
  return `Rewrite each Korean "why" text so it follows the writing rules and fixes the listed problems. Keep its meaning and any amounts. Return the same keys.

${WRITING_RULES}

Plain words to use (term → plain word):
${plainWordList()}`;
}

export function describeIssues(issues: readonly ToneIssue[]): string {
  return issues
    .map((i) => `${i.rule}${i.detail ? ` (${i.detail})` : ""}: ${i.sentence}`)
    .join("\n");
}
