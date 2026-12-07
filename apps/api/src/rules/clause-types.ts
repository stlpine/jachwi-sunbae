import type { ClauseType, Signal, Stage } from "@jachwi/shared";
import { BASIS_IDS } from "@jachwi/shared/reference";
import { normalize } from "./text.ts";

// Keyword dictionaries for the second, LLM-independent classification (SPEC 8.3 유형
// 교차 확인). Matched on normalized text, so keywords are written without spaces.
const KEYWORDS: Record<Exclude<ClauseType, "other">, string[]> = {
  deposit_payment: ["보증금", "계약금", "중도금", "잔금", "입금계좌"],
  maintenance_fee: ["관리비", "공과금", "수도료", "전기료", "가스사용료", "인터넷사용료"],
  repairs: ["수리", "수선", "고장", "보일러", "누수", "하자"],
  restoration: ["원상복구", "원상회복", "원래의상태"],
  cleaning_fee: ["청소비", "청소", "퇴실청소"],
  options: ["옵션", "에어컨", "냉장고", "세탁기", "인덕션", "가전", "붙박이"],
  early_termination: [
    "중도해지",
    "중도퇴실",
    "중도에",
    "기간만료전",
    "만기전퇴실",
    "새로운임차인",
    "다음세입자",
    "다음임차인",
    "중개수수료",
  ],
  renewal: ["갱신", "재계약", "묵시적", "연장"],
  rent_arrears: ["연체", "자동해약", "강제퇴실", "명도"],
  rent_change: ["증액", "인상", "증감"],
  move_in_report: ["전입신고", "주민등록", "확정일자"],
  mortgage: ["근저당", "저당권", "담보권", "담보"],
  pets: ["반려동물", "애완", "동물", "강아지", "고양이"],
  brokerage: ["중개보수", "중개수수료", "부가가치세"],
};

// Money terms specific enough to bring in their type's items even when the clause is
// mainly about something else: "중도퇴실 및 만기퇴실시 퇴실청소비 10만원은 임차인 부담".
const ALSO_TYPES: Partial<Record<ClauseType, string[]>> = {
  cleaning_fee: ["청소비"],
};

export function alsoTypes(text: string): ClauseType[] {
  const n = normalize(text);
  return Object.entries(ALSO_TYPES)
    .filter(([, words]) => words.some((w) => n.includes(w)))
    .map(([type]) => type as ClauseType);
}

// Types a clause's keywords point to. Empty when nothing matches.
export function keywordTypes(text: string): Set<ClauseType> {
  const n = normalize(text);
  const types = new Set<ClauseType>();
  for (const [type, words] of Object.entries(KEYWORDS)) {
    if (words.some((w) => n.includes(w))) types.add(type as ClauseType);
  }
  return types;
}

// Agreement between the LLM's type and the keyword rules. "other" and clauses with no
// keyword hit can't be cross-checked, so they don't count as disagreement.
export function typesAgree(llmType: ClauseType, text: string): boolean {
  const found = keywordTypes(text);
  return llmType === "other" || found.size === 0 || found.has(llmType);
}

// Basis IDs each type may cite (SPEC 8.3 근거 조문 범위). An entry also allows its
// paragraphs: "hlpa-6_3" covers "hlpa-6_3-1".
const GENERAL_BASIS = ["hlpa-10", "civil-652", "std-11", "std-notice-7"];
const ALLOWED_BASIS: Record<ClauseType, string[]> = {
  deposit_payment: [
    "std-1",
    "std-5",
    "std-9",
    "hlpa-3_2",
    "hlpa-8",
    "hlpa-decree-10",
    "hlpa-decree-11",
  ],
  maintenance_fee: ["std-1", "std-10"],
  repairs: ["civil-623", "civil-626", "civil-634", "std-3", "std-4"],
  restoration: ["std-9", "civil-654"],
  cleaning_fee: ["std-9", "std-10"],
  options: ["civil-623", "std-3", "std-4-2", "std-9"],
  early_termination: ["hlpa-4", "hlpa-6_2", "civil-635", "std-12"],
  renewal: ["hlpa-6", "hlpa-6_2", "hlpa-6_3", "hlpa-7", "std-8", "std-notice-4", "std-notice-5"],
  rent_change: [
    "hlpa-7",
    "hlpa-7_2",
    "hlpa-10_2",
    "hlpa-decree-8",
    "hlpa-decree-9",
    "std-notice-3",
  ],
  move_in_report: [
    "hlpa-3",
    "hlpa-3_2",
    "hlpa-3_6",
    "std-special-1",
    "std-notice-1",
    "std-notice-2",
  ],
  mortgage: ["hlpa-3_2", "hlpa-8", "std-special-1", "std-special-2", "std-notice-1"],
  pets: ["std-4-1", "std-9", "civil-629"],
  rent_arrears: ["civil-640", "std-7", "hlpa-6-3", "hlpa-6_3-1"],
  brokerage: ["std-12"],
  other: [],
};

const covers = (entry: string, id: string) => id === entry || id.startsWith(`${entry}-`);

export function basisAllowed(type: ClauseType, id: string): boolean {
  return [...GENERAL_BASIS, ...ALLOWED_BASIS[type]].some((entry) => covers(entry, id));
}

// Every real ID a type may cite, for the prompt's basis catalog.
export function basisCandidates(type: ClauseType): string[] {
  return [...BASIS_IDS].filter((id) => basisAllowed(type, id));
}

// What items a clause type produces (SPEC 7.2 table). The LLM only fills in details
// such as amounts and the plain-language reason; it cannot add rows (SPEC 8.3 항목
// 생성 규칙). Types without rows produce no items yet.
export type ItemTemplate = {
  id: string;
  type: ClauseType;
  stage: Stage;
  task: string;
  signal: Signal;
  basis: string[];
};

export const ITEM_TEMPLATES: readonly ItemTemplate[] = [
  {
    id: "cleaning-fee-negotiate",
    type: "cleaning_fee",
    stage: "before_signing",
    task: "청소비를 나갈 때 방 상태를 보고 정하자고 말해 보세요.",
    signal: "yellow",
    basis: ["std-9"],
  },
  {
    id: "cleaning-fee-photo",
    type: "cleaning_fee",
    stage: "move_in_day",
    task: "방 청소 상태를 사진으로 찍어 두세요.",
    signal: "green",
    basis: ["std-9"],
  },
  {
    id: "repairs-landlord",
    type: "repairs",
    stage: "before_signing",
    task: "보일러 같은 큰 설비는 집주인분이 고치는 걸로 바꿔 달라고 말해 보세요.",
    signal: "red",
    basis: ["civil-623", "std-4-3"],
  },
  {
    id: "repairs-check",
    type: "repairs",
    stage: "move_in_day",
    task: "보일러가 잘 작동하는지 확인하고 상태를 기록해 두세요.",
    signal: "green",
    basis: ["civil-623"],
  },
  {
    id: "options-check",
    type: "options",
    stage: "move_in_day",
    task: "옵션 가전을 하나씩 5분 이상 켜 보고 기록해 두세요.",
    signal: "green",
    basis: ["civil-623"],
  },
  {
    id: "maintenance-fee-ask",
    type: "maintenance_fee",
    stage: "before_signing",
    task: "관리비에 무엇이 포함되는지 물어보세요.",
    signal: "yellow",
    basis: ["std-1"],
  },
  {
    id: "maintenance-fee-meters",
    type: "maintenance_fee",
    stage: "move_in_day",
    task: "전기·가스·수도 계량기 숫자를 사진으로 찍어 두세요.",
    signal: "green",
    basis: ["std-10-1"],
  },
  {
    id: "restoration-wear",
    type: "restoration",
    stage: "before_signing",
    task: "살면서 자연스럽게 낡은 부분은 고쳐 놓지 않아도 되는지 확인해 보세요.",
    signal: "yellow",
    basis: ["std-9"],
  },
  {
    id: "restoration-photo",
    type: "restoration",
    stage: "move_in_day",
    task: "벽과 바닥의 흠집을 사진으로 찍어 두세요.",
    signal: "green",
    basis: ["std-9"],
  },
  {
    id: "early-termination-cap",
    type: "early_termination",
    stage: "before_signing",
    task: "중간에 나가게 되면 얼마까지 내야 하는지 정해 달라고 말해 보세요.",
    signal: "yellow",
    basis: [],
  },
  {
    id: "renewal-calendar",
    type: "renewal",
    stage: "move_in_day",
    task: "계약 끝나기 2개월 전 날짜를 달력에 적어 두세요.",
    signal: "green",
    basis: ["hlpa-6-1", "std-notice-4"],
  },
  {
    id: "renewal-leave-notice",
    type: "renewal",
    stage: "move_in_day",
    task: "자동으로 연장된 뒤 나가고 싶으면, 나갈 날보다 3개월 먼저 집주인분께 알려 주세요.",
    signal: "green",
    basis: ["hlpa-6_2", "std-notice-4"],
  },
  {
    id: "rent-arrears-ask",
    type: "rent_arrears",
    stage: "before_signing",
    task: "월세가 밀리면 바로 나가야 하는지 집주인분께 물어보세요.",
    signal: "yellow",
    basis: ["civil-640", "std-7-2"],
  },
  {
    id: "rent-arrears-autopay",
    type: "rent_arrears",
    stage: "move_in_day",
    task: "월세 내는 날에 맞춰 자동이체를 걸어 두세요.",
    signal: "green",
    basis: ["civil-640"],
  },
  {
    id: "pets-ask",
    type: "pets",
    stage: "before_signing",
    task: "반려동물을 키울 생각이 있으면 서명 전에 집주인분께 말해 보세요.",
    signal: "green",
    basis: [],
  },
  {
    id: "move-in-report-allow",
    type: "move_in_report",
    stage: "before_signing",
    task: "전입신고를 할 수 있게 이 특약을 빼 달라고 말해 보세요.",
    signal: "red",
    basis: ["hlpa-3-1", "std-notice-1"],
  },
];

export function templatesFor(type: ClauseType): ItemTemplate[] {
  return ITEM_TEMPLATES.filter((t) => t.type === type);
}

// Questions for content a contract should have but doesn't (SPEC 7.2 빠진 내용).
export type MissingContext = {
  types: ReadonlySet<ClauseType>; // types found among the contract's clauses
  multiHousehold?: boolean; // 다가구주택; from the user, not the contract
  hasMortgage?: boolean; // 근저당; from the 등기부, not the contract
};

type MissingQuestion = {
  id: string;
  question: string;
  why: string;
  applies: (ctx: MissingContext) => boolean;
};

export const MISSING_QUESTIONS: readonly MissingQuestion[] = [
  {
    id: "multi-household-deposits",
    question: "이 건물에 다른 세입자분들 보증금이 총 얼마인지 확인할 수 있을까요?",
    why: "다가구주택은 다른 세입자 보증금이 등기부에 안 보여요. 나보다 먼저 받을 돈이 많으면 내 보증금이 위험할 수 있어요.",
    applies: (ctx) => ctx.multiHousehold === true,
  },
  {
    id: "move-in-report-ok",
    question: "전입신고 해도 괜찮죠?",
    why: "전입신고를 못 하게 하는 집은 보증금을 지키기 어려워요. 이 질문에 머뭇거리면 다시 생각해 보세요.",
    applies: () => true,
  },
  {
    id: "maintenance-fee-contents",
    question: "관리비에는 뭐가 포함돼 있나요? 인터넷, 수도, 가스는요?",
    why: "월세가 싸 보여도 관리비가 비싸면 실제로 내는 돈이 더 많아요.",
    applies: (ctx) => !ctx.types.has("maintenance_fee"),
  },
  {
    id: "early-termination-terms",
    question: "중간에 나가게 되면 어떻게 되나요? 중개 수수료는 누가 내요?",
    why: "대학생은 휴학, 교환학생, 취업으로 중간에 나가는 경우가 많아요. 미리 정해 두면 나중에 다툴 일이 줄어요.",
    applies: (ctx) => !ctx.types.has("early_termination"),
  },
  {
    id: "mortgage-payoff",
    question: "등기부에 있는 은행 빚은 잔금 전에 갚으시나요?",
    why: "빚이 남아 있으면 집이 경매로 넘어갈 때 은행이 나보다 먼저 돈을 가져가요.",
    applies: (ctx) => ctx.hasMortgage === true,
  },
];

export function missingQuestions(ctx: MissingContext): MissingQuestion[] {
  return MISSING_QUESTIONS.filter((q) => q.applies(ctx));
}
