import type { AnalysisErrorCode, Signal, Stage } from "@jachwi/shared";
import type { Moment, Phase } from "@/lib/timeline";

// Every sentence the app shows. `messages` must pass the tone checker (SPEC 5.1; see
// copy.test.ts); `labels` are short UI labels and buttons, which aren't sentences.

export const messages = {
  intro: [
    "내 계약서가 체크리스트가 돼요.",
    "처음 자취하는 내 보증금, 사인부터 이사까지 챙겨드려요.",
  ],
  uploadHint: "계약서 모든 쪽을 밝은 곳에서 찍어 주세요. PDF도 올릴 수 있어요.",
  sampleLoaded: "실제 계약서에서 개인정보를 가린 예시예요. 아래 버튼을 눌러 분석해 보세요.",
  // SPEC 10 개인정보: only what the masking and storage actually do.
  privacy: [
    "주민번호, 연락처, 계좌번호는 AI에게 보내기 전에 가려요.",
    "계약서 아래 서명란(이름, 주소)도 함께 가려요.",
    "계약서 사진은 자취선배 서버에 남기지 않아요.",
  ],
  tooManyPages: "한 번에 10장까지 올릴 수 있어요. 꼭 필요한 쪽만 남겨 주세요.",
  analyzing: ["계약서를 읽고 있어요.", "표준계약서와 비교하고 있어요.", "할 일을 정리하고 있어요."],
  // Shown one by one while the analysis runs (SPEC 6). Each restates a checklist item.
  waitTips: [
    "잔금을 내기 직전에 등기부를 한 번 더 보세요. 인터넷등기소에서 바로 볼 수 있어요.",
    "전입신고와 확정일자는 잔금 날 바로 받아 두세요. 정부24에서 온라인으로도 할 수 있어요.",
    "특약은 서명하기 전에 바꿔 달라고 말할 수 있어요. 궁금한 문장은 미리 적어 두세요.",
    "입주하는 날 방 사진을 찍어 두세요. 나갈 때 원래 있던 흠집이라는 증거가 돼요.",
    "이사하는 날 전기, 가스, 수도 계량기 숫자를 찍어 두세요. 이전 세입자가 쓴 요금을 대신 내지 않아도 돼요.",
    "입주하면 도어락 비밀번호를 바꾸고 열쇠 개수를 적어 두세요.",
  ],
  confirmIntro: "계약서에서 읽은 내용이에요. 다른 곳이 있으면 고쳐 주세요.",
  // When the app reopens an analysis that was never confirmed (SPEC 6).
  resumedConfirm: "지난번에 올린 계약서예요. 이어서 확인하거나 다른 계약서를 올려 주세요.",
  mismatch: "같은 칸을 두 가지로 읽었어요. 계약서를 보고 맞는 쪽을 골라 주세요.",
  standardDiff: (n: number) =>
    n === 0 ? "표준계약서와 다른 곳이 없어요." : `표준계약서와 다른 곳이 ${n}군데 있어요.`,
  nonStandard: "표준계약서가 아닌 다른 양식이에요. 조항을 하나하나 다 읽었어요.",
  needsReview: "확인해 보면 좋아요. 전문가에게 한 번 더 물어보세요.",
  emptyStage: "이 시점에 할 일은 없어요.",
  noDates: "잔금 날과 입주 날을 알려 주시면 그날 할 일을 맨 위에 보여 드려요.",
  // 오늘 할 일 banner (SPEC 6, 7.4), by where today falls between the dates.
  today: (phase: Phase): string | null => {
    switch (phase.name) {
      case "unknown":
        return null;
      case "before_balance":
        return `잔금 날까지 ${phase.days}일 남았어요. 서명 전 할 일부터 챙겨 보세요.`;
      case "balance_day":
        return phase.alsoMoveIn
          ? "오늘은 잔금 날이자 입주 날이에요. 잔금 내기 전에 등기부부터 확인해 보세요."
          : "오늘은 잔금 날이에요. 잔금 내기 전에 등기부부터 확인해 보세요.";
      case "before_move_in":
        return `입주 날까지 ${phase.days}일 남았어요. 입주 날 할 일을 미리 봐 두세요.`;
      case "move_in_day":
        return "오늘은 입주 날이에요. 짐을 풀기 전에 방 상태부터 사진으로 남겨 두세요.";
      case "first_week":
        return `입주한 지 ${phase.day}일 됐어요. 새로 찾은 하자가 있으면 집주인분께 알려 주세요.`;
      case "settled":
        return "입주 기록은 나갈 때까지 여기 있어요. 필요할 때 다시 열어 보세요.";
    }
  },
  // Shown from the day after 전입신고 is checked off (SPEC 7.4).
  protectedNow: "이제 내 보증금을 지킬 준비가 끝났어요.",
  loading: "기록을 불러오고 있어요.",
  saveFailed: "체크한 내용을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.",
  // SPEC 6 가입: no accounts, so this link is how a record reaches another device.
  linkNote:
    "이 링크로 다른 기기에서도 내 기록을 볼 수 있어요. 링크를 가진 사람은 누구나 볼 수 있으니 나만 보관해 주세요.",
  linkCopied: "링크를 복사했어요.",
  // 입주 날 방 상태 점검 (SPEC 7.5, 7.6)
  roomCardIntro: "물, 보일러, 벽과 바닥까지 한 곳씩 확인하고 사진으로 남겨요.",
  photoTip: "멀리서 한 장, 가까이서 한 장 찍어 주세요. 손가락을 옆에 두면 크기를 알 수 있어요.",
  photoTime: "앱에서 찍은 사진은 찍은 시각이 함께 저장돼요.",
  photoFailed: "사진을 올리지 못했어요. 인터넷 연결을 확인하고 다시 찍어 주세요.",
  roomDone: (places: number) =>
    `오늘 ${places}곳을 확인했어요. 이 기록이 나갈 때 내 보증금을 지켜 줘요.`,
  noDefects: "찾은 하자가 없어요. 사진은 나갈 때까지 여기 있어요.",
  sendDefects: "이 목록을 집주인분께 문자로 보내세요. 원래 있던 하자라는 기록이 남아요.",
  defectsCopied: "목록을 복사했어요.",
  // Fake LLM mode: say so, since the result won't match the uploaded photo.
  sampleResult: "예시 계약서로 만든 결과예요. 올린 사진의 내용과 다를 수 있어요.",
  disclaimer: "계약서 이해를 돕는 정보예요. 법률 자문이 필요하면 전문가와 상담해 주세요.",
  errors: {
    no_pages: "사진을 한 장 이상 올려 주세요.",
    unsupported_type: "사진이나 PDF만 올릴 수 있어요. 다른 파일은 빼고 올려 주세요.",
    too_large: "사진이 너무 크거나 많아요. 10장 안으로 다시 올려 주세요.",
    llm_unavailable: "지금은 계약서를 읽을 수 없어요. 잠시 뒤에 다시 시도해 주세요.",
    llm_busy: "지금 사용하는 분이 많아요. 1분 뒤에 다시 시도해 주세요.",
    rate_limited: "오늘은 더 분석할 수 없어요. 내일 다시 시도해 주세요.",
    too_fast: "잠깐 사이에 요청이 많았어요. 1분 뒤에 다시 시도해 주세요.",
    daily_limit: "오늘 준비한 분석이 모두 끝났어요. 내일 다시 시도해 주세요.",
    analysis_failed: "계약서를 읽다가 문제가 생겼어요. 다시 한 번 올려 주세요.",
    not_a_contract: "계약서를 찾지 못했어요. 계약서 글자가 잘 보이게 밝은 곳에서 다시 찍어 주세요.",
    network: "인터넷 연결을 확인하고 다시 시도해 주세요.",
    timeout: "분석이 너무 오래 걸렸어요. 잠시 뒤에 다시 시도해 주세요.",
    unreadable_file: "파일을 열지 못했어요. 사진으로 찍어서 올려 주세요.",
  } satisfies Record<AnalysisErrorCode | "network" | "timeout" | "unreadable_file", string>,
};

export const labels = {
  takePhoto: "사진 찍기",
  chooseFiles: "사진·PDF 고르기",
  trySample: "예시 계약서로 해 보기",
  waitTipTitle: "알아 두면 좋아요",
  privacyTitle: "개인정보는 가린 뒤에 읽어요",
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
  todayTitle: "오늘 할 일",
  myRecord: "내 기록",
  roomCheck: "방 상태 점검",
  showOnPhoto: "사진에서 보기",
  close: "닫기",
  startRoomCheck: "점검 시작하기",
  continueRoomCheck: "이어서 점검하기",
  roomProgress: (done: number, total: number) => `${done}/${total}곳 확인`,
  what: "확인할 것",
  how: "이렇게 확인해요",
  photos: "사진",
  uploading: "올리는 중",
  deletePhoto: "사진 지우기",
  defects: "찾은 하자",
  ownDefect: "목록에 없으면 직접 적기",
  addDefect: "추가",
  prev: "이전",
  next: "확인했어요",
  finish: "점검 마치기",
  backToChecklist: "체크리스트로 돌아가기",
  fromContract: "내 계약서",
  copyDefects: "목록 복사하기",
  urgentDefects: "바로 고쳐 달라고 할 곳",
  otherDefects: "입주 전부터 있던 곳",
  copyLink: "내 기록 링크 복사",
  todayTag: "오늘",
  basicItems: "누구나 챙기는 기본 할 일",
  contractItems: "내 계약서에서 나온 할 일",
  dDay: (days: number) => (days === 0 ? "D-day" : days > 0 ? `D-${days}` : `D+${-days}`),
};

export const MOMENT_LABELS: Record<Moment, string> = {
  before_balance: "잔금 내기 전",
  after_balance: "잔금 낸 직후",
  move_in: "입주 날",
  first_week: "입주 첫 주",
};

export type BasicItem = {
  id: string;
  moment: Moment;
  task: string;
  why: string;
  basis: string[];
  link?: { name: string; url: string };
  // Hidden when the contract already produced this item from a clause template.
  coveredBy?: string;
};

// 기본 항목 (SPEC 7.2, 7.4): what every renter needs, kept apart from contract items.
export const BASIC_ITEMS: BasicItem[] = [
  {
    id: "basic-registry",
    moment: "before_balance",
    task: "잔금 내기 전에 등기부를 한 번 더 확인해 보세요.",
    why: "계약한 뒤에 집주인이 집을 담보로 새로 빚을 냈는지 마지막으로 확인해요. 인터넷등기소에서 바로 볼 수 있어요.",
    basis: [],
    link: { name: "인터넷등기소", url: "https://www.iros.go.kr" },
  },
  {
    id: "basic-inspect",
    moment: "before_balance",
    task: "잔금 내기 전에 방 상태를 둘러보세요.",
    why: "돈을 다 내기 전에 확인해야 고쳐 달라고 말하기 쉬워요. 물, 보일러, 곰팡이, 벽과 바닥을 봐요.",
    basis: [],
  },
  {
    id: "basic-move-in-report",
    moment: "after_balance",
    task: "잔금 낸 날 전입신고를 하고 확정일자를 받으세요.",
    why: "전입신고는 이 집에 산다고 알리는 거예요. 확정일자는 계약서에 받는 날짜 도장이에요. 둘 다 있어야 집이 경매로 넘어가도 보증금을 먼저 돌려받을 수 있어요. 정부24에서 온라인으로도 할 수 있어요.",
    basis: ["hlpa-3-1", "hlpa-3_2-2"],
    link: { name: "정부24", url: "https://www.gov.kr" },
  },
  {
    id: "basic-meters",
    moment: "move_in",
    task: "전기·가스·수도 계량기 숫자를 사진으로 찍어 두세요.",
    why: "이전 세입자가 쓴 요금을 대신 내지 않아도 돼요.",
    basis: [],
    coveredBy: "maintenance-fee-meters",
  },
  {
    id: "basic-lock",
    moment: "move_in",
    task: "현관 비밀번호를 바꾸고 받은 열쇠 개수를 적어 두세요.",
    why: "이전 세입자도 비밀번호를 알고 있을 수 있어요. 열쇠 개수를 적어 두면 나갈 때 다툴 일이 줄어요.",
    basis: [],
  },
  {
    id: "basic-defects",
    moment: "move_in",
    task: "찾은 하자는 사진과 함께 집주인분께 문자로 보내세요.",
    why: "원래 있던 하자라는 걸 집주인분도 알았다는 기록이 남아요.",
    basis: [],
  },
  {
    id: "basic-first-week",
    moment: "first_week",
    task: "살면서 새로 찾은 하자도 일주일 안에 집주인분께 알리세요.",
    why: "곰팡이나 물 새는 곳은 며칠 살아 봐야 보이기도 해요.",
    basis: [],
  },
];

export const STAGE_LABELS: Record<Stage, string> = {
  before_signing: "서명 전",
  balance_day: "잔금 날",
  move_in_day: "입주 날",
};

// SPEC 5.2: actions, not scary words. Ordinary to-dos (green) get no label.
export const SIGNAL_LABELS: Record<Exclude<Signal, "green">, string> = {
  yellow: "🟡 확인해 봐요",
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

export type DefectChoice = { text: string; urgent: boolean };

export type RoomStep = {
  id: string;
  zone: string;
  what: string;
  how: string;
  defects: DefectChoice[];
  // Only on the check when the contract produced this clause template (SPEC 7.5).
  fromTemplate?: string;
};

const fix = (text: string): DefectChoice => ({ text, urgent: true });
const note = (text: string): DefectChoice => ({ text, urgent: false });

// SPEC 7.5 zones and the 7.6 defect choices, in walking order.
export const ROOM_STEPS: RoomStep[] = [
  {
    id: "water",
    zone: "물",
    what: "수압, 온수, 배수",
    how: "세면대, 샤워기, 싱크대 물을 함께 틀어 보세요. 뜨거운 물이 1분 안에 나오는지, 물이 잘 빠지는지 봐요.",
    defects: [note("뜨거운 물이 늦게 나와요"), note("물이 잘 안 빠져요"), note("수압이 약해요")],
  },
  {
    id: "boiler",
    zone: "보일러",
    what: "작동, 물 새는 곳",
    how: "난방을 켜고 10분 뒤 바닥이 따뜻해지는지 확인해요. 보일러 아래에 물 자국이 있는지도 봐요.",
    defects: [fix("난방이 안 돼요"), fix("보일러 아래로 물이 새요")],
  },
  {
    id: "mold",
    zone: "곰팡이·물 자국",
    what: "벽 모서리, 창틀, 천장, 화장실 실리콘",
    how: "가구 뒤와 붙박이장 안쪽까지 봐요. 검은 점이나 누런 얼룩이 있으면 찍어 두세요.",
    defects: [note("곰팡이가 있어요"), fix("물이 샌 자국이 있어요")],
  },
  {
    id: "walls",
    zone: "벽·바닥",
    what: "벽지 찢김, 얼룩, 못 자국, 바닥 긁힘과 들뜸",
    how: "핸드폰 플래시를 비스듬히 비추면 작은 흠집도 잘 보여요.",
    defects: [
      note("벽지가 찢어져 있어요"),
      note("벽에 얼룩이 있어요"),
      note("못 자국이 있어요"),
      note("바닥이 긁혀 있어요"),
      note("바닥이 들떠 있어요"),
    ],
  },
  {
    id: "windows",
    zone: "창문·문",
    what: "잠금장치, 방충망, 틈새",
    how: "창문을 모두 열고 닫아 보고 잠가 보세요. 방충망에 구멍이 있는지 봐요.",
    defects: [
      fix("잠금장치가 잘 안 잠겨요"),
      note("방충망에 구멍이 있어요"),
      note("창문 틈으로 바람이 들어와요"),
    ],
  },
  {
    id: "options",
    zone: "옵션 가전",
    what: "계약서에 적힌 옵션 가전",
    how: "하나씩 켜서 5분 넘게 돌려 보세요. 흠집이 있으면 가까이서 찍어 두세요.",
    defects: [note("작동하지 않는 가전이 있어요"), note("가전에 흠집이 있어요")],
    fromTemplate: "options-check",
  },
  {
    id: "electric",
    zone: "전기",
    what: "콘센트, 전등, 화재경보기",
    how: "핸드폰 충전기를 콘센트마다 꽂아 보세요. 전등도 하나씩 켜 봐요.",
    defects: [
      note("안 되는 콘센트가 있어요"),
      note("안 켜지는 전등이 있어요"),
      note("화재경보기가 없거나 안 울려요"),
    ],
  },
  {
    id: "cleaning",
    zone: "청소 상태",
    what: "바닥, 화장실, 주방",
    how: "방 전체가 나오게 찍고, 더러운 곳은 가까이서 한 장 더 찍어 두세요.",
    defects: [note("청소가 안 되어 있어요")],
    fromTemplate: "cleaning-fee-photo",
  },
  {
    id: "meters",
    zone: "계량기",
    what: "전기, 가스, 수도 계량기 숫자",
    how: "숫자가 잘 보이게 가까이서 찍어 두세요. 이전 세입자가 쓴 요금을 대신 내지 않아도 돼요.",
    defects: [],
  },
];

// The message the user sends the landlord (SPEC 7.6). It is the user's own words, so
// it reads as a tenant writing, not as the app.
export function defectMessage(m: {
  date: string;
  urgent: string[];
  other: string[];
  photoCount: number;
}): string {
  const lines = [`안녕하세요. ${m.date}에 입주하면서 방 상태를 확인했어요.`];
  if (m.urgent.length)
    lines.push("", "바로 고쳐 주셨으면 하는 곳", ...m.urgent.map((d) => `- ${d}`));
  if (m.other.length) lines.push("", "입주 전부터 있던 곳", ...m.other.map((d) => `- ${d}`));
  lines.push("", `사진 ${m.photoCount}장을 찍어 두었어요. 확인 부탁드려요.`);
  return lines.join("\n");
}
