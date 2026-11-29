import type { AnalysisErrorCode, Signal, Stage } from "@jachwi/shared";

// Every sentence the app shows. `messages` must pass the tone checker (SPEC 5.1; see
// copy.test.ts); `labels` are short UI labels and buttons, which aren't sentences.

export const messages = {
  intro: [
    "내 계약서가 체크리스트가 돼요.",
    "처음 자취하는 내 보증금, 사인부터 이사까지 챙겨드려요.",
  ],
  uploadHint: "계약서 모든 쪽을 밝은 곳에서 찍어 주세요. PDF도 올릴 수 있어요.",
  privacy: "주민번호, 연락처, 계좌번호는 가린 뒤에 읽어요.",
  tooManyPages: "한 번에 10장까지 올릴 수 있어요. 꼭 필요한 쪽만 남겨 주세요.",
  analyzing: ["계약서를 읽고 있어요.", "표준계약서와 비교하고 있어요.", "할 일을 정리하고 있어요."],
  confirmIntro: "계약서에서 읽은 내용이에요. 다른 곳이 있으면 고쳐 주세요.",
  mismatch: "사진과 글자를 다르게 읽었어요. 계약서를 보고 맞는 쪽을 골라 주세요.",
  standardDiff: (n: number) =>
    n === 0 ? "표준계약서와 다른 곳이 없어요." : `표준계약서와 다른 곳이 ${n}군데 있어요.`,
  nonStandard: "표준계약서와 다른 양식이에요. 조항을 하나씩 모두 읽었어요.",
  needsReview: "확인해 보면 좋아요. 전문가에게 한 번 더 물어보세요.",
  emptyStage: "이 시점에 할 일은 없어요.",
  disclaimer: "계약서 이해를 돕는 정보예요. 법률 자문이 필요하면 전문가와 상담해 주세요.",
  errors: {
    no_pages: "사진을 한 장 이상 올려 주세요.",
    unsupported_type: "사진이나 PDF만 올릴 수 있어요. 다른 파일은 빼고 올려 주세요.",
    too_large: "사진이 너무 크거나 많아요. 10장 안으로 다시 올려 주세요.",
    llm_unavailable: "지금은 계약서를 읽을 수 없어요. 잠시 뒤에 다시 시도해 주세요.",
    llm_busy: "지금 사용하는 분이 많아요. 1분 뒤에 다시 시도해 주세요.",
    analysis_failed: "계약서를 읽다가 문제가 생겼어요. 다시 한 번 올려 주세요.",
    network: "인터넷 연결을 확인하고 다시 시도해 주세요.",
    unreadable_file: "파일을 열지 못했어요. 사진으로 찍어서 올려 주세요.",
  } satisfies Record<AnalysisErrorCode | "network" | "unreadable_file", string>,
};

export const labels = {
  takePhoto: "사진 찍기",
  chooseFiles: "사진·PDF 고르기",
  analyze: "이 계약서 분석하기",
  removePage: "이 쪽 빼기",
  page: (n: number) => `${n}쪽`,
  confirmTitle: "이 내용이 맞나요?",
  confirm: "맞아요, 체크리스트 보기",
  edit: "고치기",
  done: "완료",
  monthlyCost: "한 달에 내는 돈",
  checklistTitle: "내 계약 체크리스트",
  why: "왜 해야 하나요",
  source: "계약서 문장",
  basis: "근거 보기",
  startOver: "다른 계약서 올리기",
  freeChecks: "무료로 확인할 수 있는 곳",
  ocrValue: "글자로 읽은 값",
  llmValue: "사진으로 읽은 값",
};

export const STAGE_LABELS: Record<Stage, string> = {
  before_signing: "서명 전",
  balance_day: "잔금 날",
  move_in_day: "입주 날",
};

// SPEC 5.2: actions, not scary words.
export const SIGNAL_LABELS: Record<Signal, string> = {
  green: "🟢 괜찮아요",
  yellow: "🟡 확인해봐요",
  red: "🔴 꼭 바꿔요",
};

export const FIELD_LABELS: Record<string, string> = {
  deposit: "보증금",
  downPayment: "계약금",
  interimPayment: "중도금",
  balance: "잔금",
  monthlyRent: "월세",
  balanceDate: "잔금 날",
  handoverDate: "입주 날",
  leaseEndDate: "계약 끝나는 날",
};

// Free public services to link out to instead of doing 권리분석 ourselves (SPEC 4, 7.7).
export const FREE_CHECKS = [
  { name: "인터넷등기소", what: "등기부 보기", url: "https://www.iros.go.kr" },
  { name: "정부24", what: "전입신고", url: "https://www.gov.kr" },
];
