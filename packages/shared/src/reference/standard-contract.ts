import { z } from "zod";

// Structured 법무부 주택임대차표준계약서 (2023-10 edition; source PDF and provenance in
// packages/shared/reference/). Used for clause matching, blank checks, and basis IDs.
// Text keeps the official wording; compare against OCR with whitespace ignored, since
// the PDF wraps lines mid-word.

export const LeaseType = z.enum(["monthly_with_deposit", "jeonse", "monthly"]);
export type LeaseType = z.infer<typeof LeaseType>;

export const ContractParagraph = z.object({
  id: z.string().regex(/^std-\d+(-\d+)?$/),
  number: z.number().int().positive().nullable(), // 항 number; null when the clause has one
  text: z.string().min(1),
});

export const ContractClause = z.object({
  id: z.string().regex(/^std-\d+$/),
  number: z.number().int().positive(),
  title: z.string().min(1),
  paragraphs: z.array(ContractParagraph).min(1),
});
export type ContractClause = z.infer<typeof ContractClause>;

export const SpecialTerm = z.object({
  id: z.string().regex(/^std-special-\d+$/),
  text: z.string().min(1),
});
export type SpecialTerm = z.infer<typeof SpecialTerm>;

export const BlankKind = z.enum([
  "money",
  "date",
  "day_of_month",
  "percent",
  "area",
  "text",
  "choice",
]);

export const ContractBlank = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  section: z.string().min(1), // a clause/special-term id, or a header section name
  label: z.string().min(1),
  kind: BlankKind,
  options: z.array(z.string()).optional(), // for kind "choice"
  // Empty → a 서명 전 question (SPEC 8.3 빈칸 확인).
  askIfEmpty: z.boolean(),
  // Blanks in one group count as filled when any one of them is.
  group: z.string().optional(),
  // Only these lease types need it; omitted means all.
  appliesTo: z.array(LeaseType).optional(),
});
export type ContractBlank = z.infer<typeof ContractBlank>;

export const ContractNotice = z.object({
  id: z.string().regex(/^std-notice-\d+$/),
  title: z.string().min(1),
  text: z.string().min(1),
});
export type ContractNotice = z.infer<typeof ContractNotice>;

export const StandardContract = z.object({
  edition: z.string(),
  sourceUrl: z.url(),
  clauses: z.array(ContractClause),
  specialTerms: z.array(SpecialTerm),
  blanks: z.array(ContractBlank),
  notices: z.array(ContractNotice), // 별지1 중요확인사항
});
export type StandardContract = z.infer<typeof StandardContract>;

const clauses: ContractClause[] = [
  {
    id: "std-1",
    number: 1,
    title: "보증금과 차임 및 관리비",
    paragraphs: [
      {
        id: "std-1",
        number: null,
        text: "위 부동산의 임대차에 관하여 임대인과 임차인은 합의에 의하여 보증금과 차임 및 관리비를 아래와 같이 지불하기로 한다.",
      },
    ],
  },
  {
    id: "std-2",
    number: 2,
    title: "임대차기간",
    paragraphs: [
      {
        id: "std-2",
        number: null,
        text: "임대인은 임차주택을 임대차 목적대로 사용‧수익할 수 있는 상태로 년 월 일까지 임차인에게 인도하고, 임대차기간은 인도일로부터 년 월 일까지로 한다.",
      },
    ],
  },
  {
    id: "std-3",
    number: 3,
    title: "입주 전 수리",
    paragraphs: [
      {
        id: "std-3",
        number: null,
        text: "임대인과 임차인은 임차주택의 수리가 필요한 시설물 및 비용부담에 관하여 다음과 같이 합의한다.",
      },
    ],
  },
  {
    id: "std-4",
    number: 4,
    title: "임차주택의 사용·관리·수선",
    paragraphs: [
      {
        id: "std-4-1",
        number: 1,
        text: "임차인은 임대인의 동의 없이 임차주택의 구조변경 및 전대나 임차권 양도를 할 수 없으며, 임대차 목적인 주거 이외의 용도로 사용할 수 없다.",
      },
      {
        id: "std-4-2",
        number: 2,
        text: "임대인은 계약 존속 중 임차주택을 사용·수익에 필요한 상태로 유지하여야 하고, 임차인은 임대인이 임차주택의 보존에 필요한 행위를 하는 때 이를 거절하지 못한다.",
      },
      {
        id: "std-4-3",
        number: 3,
        text: "임대인과 임차인은 계약 존속 중에 발생하는 임차주택의 수리 및 비용부담에 관하여 다음과 같이 합의한다. 다만, 합의되지 아니한 기타 수선비용에 관한 부담은 민법, 판례 기타 관습에 따른다. 임대인부담 (예컨대, 난방, 상․하수도, 전기시설 등 임차주택의 주요설비에 대한 노후·불량으로 인한 수선은 민법 제623조, 판례상 임대인이 부담하는 것으로 해석됨) 임차인부담 (예컨대, 임차인의 고의․과실에 기한 파손, 전구 등 통상의 간단한 수선, 소모품 교체 비용은 민법 제623조, 판례상 임차인이 부담하는 것으로 해석됨)",
      },
      {
        id: "std-4-4",
        number: 4,
        text: "임차인이 임대인의 부담에 속하는 수선비용을 지출한 때에는 임대인에게 그 상환을 청구할 수 있다.",
      },
    ],
  },
  {
    id: "std-5",
    number: 5,
    title: "계약의 해제",
    paragraphs: [
      {
        id: "std-5",
        number: null,
        text: "임차인이 임대인에게 중도금(중도금이 없을 때는 잔금)을 지급하기 전까지, 임대인은 계약금의 배액을 상환하고, 임차인은 계약금을 포기하고 이 계약을 해제할 수 있다.",
      },
    ],
  },
  {
    id: "std-6",
    number: 6,
    title: "채무불이행과 손해배상",
    paragraphs: [
      {
        id: "std-6",
        number: null,
        text: "당사자 일방이 채무를 이행하지 아니하는 때에는 상대방은 상당한 기간을 정하여 그 이행을 최고하고 계약을 해제할 수 있으며, 그로 인한 손해배상을 청구할 수 있다. 다만, 채무자가 미리 이행하지 아니할 의사를 표시한 경우의 계약해제는 최고를 요하지 아니한다.",
      },
    ],
  },
  {
    id: "std-7",
    number: 7,
    title: "계약의 해지",
    paragraphs: [
      {
        id: "std-7-1",
        number: 1,
        text: "임차인은 본인의 과실 없이 임차주택의 일부가 멸실 기타 사유로 인하여 임대차의 목적대로 사용할 수 없는 경우에는 계약을 해지할 수 있다.",
      },
      {
        id: "std-7-2",
        number: 2,
        text: "임대인은 임차인이 2기의 차임액에 달하도록 연체하거나, 제4조 제1항을 위반한 경우 계약을 해지할 수 있다.",
      },
    ],
  },
  {
    id: "std-8",
    number: 8,
    title: "갱신요구와 거절",
    paragraphs: [
      {
        id: "std-8-1",
        number: 1,
        text: "임차인은 임대차기간이 끝나기 6개월 전부터 2개월 전까지의 기간에 계약갱신을 요구할 수 있다. 다만, 임대인은 자신 또는 그 직계존속·직계비속의 실거주 등 주택임대차보호법 제6조의3 제1항 각 호의 사유가 있는 경우에 한하여 계약갱신의 요구를 거절할 수 있다.",
      },
      {
        id: "std-8-2",
        number: 2,
        text: "임대인이 주택임대차보호법 제6조의3 제1항 제8호에 따른 실거주를 사유로 갱신을 거절하였음에도 불구하고 갱신요구가 거절되지 아니하였더라면 갱신되었을 기간이 만료되기 전에 정당한 사유 없이 제3자에게 주택을 임대한 경우, 임대인은 갱신거절로 인하여 임차인이 입은 손해를 배상하여야 한다.",
      },
      {
        id: "std-8-3",
        number: 3,
        text: "제2항에 따른 손해배상액은 주택임대차보호법 제6조의3 제6항에 의한다.",
      },
    ],
  },
  {
    id: "std-9",
    number: 9,
    title: "계약의 종료",
    paragraphs: [
      {
        id: "std-9",
        number: null,
        text: "임대차계약이 종료된 경우에 임차인은 임차주택을 원래의 상태로 복구하여 임대인에게 반환하고, 이와 동시에 임대인은 보증금을 임차인에게 반환하여야 한다. 다만, 시설물의 노후화나 통상 생길 수 있는 파손 등은 임차인의 원상복구의무에 포함되지 아니한다.",
      },
    ],
  },
  {
    id: "std-10",
    number: 10,
    title: "비용의 정산",
    paragraphs: [
      {
        id: "std-10-1",
        number: 1,
        text: "임차인은 계약종료 시 공과금과 관리비를 정산하여야 한다.",
      },
      {
        id: "std-10-2",
        number: 2,
        text: "임차인은 이미 납부한 관리비 중 장기수선충당금을 임대인(소유자인 경우)에게 반환 청구할 수 있다. 다만, 관리사무소 등 관리주체가 장기수선충당금을 정산하는 경우에는 그 관리주체에게 청구할 수 있다.",
      },
    ],
  },
  {
    id: "std-11",
    number: 11,
    title: "분쟁의 해결",
    paragraphs: [
      {
        id: "std-11",
        number: null,
        text: "임대인과 임차인은 본 임대차계약과 관련한 분쟁이 발생하는 경우, 당사자 간의 협의 또는 주택임대차분쟁조정위원회의 조정을 통해 호혜적으로 해결하기 위해 노력한다.",
      },
    ],
  },
  {
    id: "std-12",
    number: 12,
    title: "중개보수 등",
    paragraphs: [
      {
        id: "std-12",
        number: null,
        text: "중개보수는 거래 가액의 %인 원(□ 부가가치세 포함 □ 불포함)으로 임대인과 임차인이 각각 부담한다. 다만, 개업공인중개사의 고의 또는 과실로 인하여 중개의뢰인간의 거래행위가 무효‧취소 또는 해제된 경우에는 그러하지 아니하다.",
      },
    ],
  },
  {
    id: "std-13",
    number: 13,
    title: "중개대상물확인․설명서 교부",
    paragraphs: [
      {
        id: "std-13",
        number: null,
        text: "개업공인중개사는 중개대상물 확인․설명서를 작성하고 업무보증관계증서(공제증서등) 사본을 첨부하여 년 월 일 임대인과 임차인에게 각각 교부한다.",
      },
    ],
  },
];

// The printed 특약사항 bullets. Landlords often delete or rewrite these, so a
// missing one is worth flagging.
const specialTerms: SpecialTerm[] = [
  {
    id: "std-special-1",
    text: "주택을 인도받은 임차인은 _______년 ____월 ____일까지 주민등록(전입신고)과 주택임대차계약서상 확정일자를 받기로 하고, 임대인은 위 약정일자의 다음날까지 임차주택에 저당권 등 담보권을 설정할 수 없다.",
  },
  {
    id: "std-special-2",
    text: "임대인이 위 특약에 위반하여 임차주택에 저당권 등 담보권을 설정한 경우에는 임차인은 임대차계약을 해제 또는 해지할 수 있다. 이 경우 임대인은 임차인에게 위 특약 위반으로 인한 손해를 배상하여야 한다.",
  },
  {
    id: "std-special-3",
    text: "임대차계약을 체결한 임차인은 임대차계약 체결 시를 기준으로 임대인이 사전에 고지하지 않은 선순위 임대차 정보(주택임대차보호법 제3조의6 제3항)가 있거나 미납 또는 체납한 국세･지방세가 _______원을 초과하는 것을 확인한 경우 임대차기간이 시작하는 날까지 제5조에도 불구하고 계약금 등의 명목으로 임대인에게 교부한 금전 기타 물건을 포기하지 않고 임대차계약을 해제할 수 있다.",
  },
  {
    id: "std-special-4",
    text: "주택임대차계약과 관련하여 분쟁이 있는 경우 임대인 또는 임차인은 법원에 소를 제기하기 전에 먼저 주택임대차분쟁조정위원회에 조정을 신청한다. ( □ 동의 □ 미동의) ※ 주택임대차분쟁조정위원회 조정을 통할 경우 60일(최대 90일) 이내 신속하게 조정 결과를 받아볼 수 있습니다.",
  },
  {
    id: "std-special-5",
    text: "주택의 철거 또는 재건축에 관한 구체적 계획 ( □ 없음 □ 있음 ※공사시기 : ※ 소요기간 : 개월)",
  },
  {
    id: "std-special-6",
    text: "상세주소가 없는 경우 임차인의 상세주소부여 신청에 대한 소유자 동의여부 ( □ 동의 □ 미동의)",
  },
];

const MONTHLY: LeaseType[] = ["monthly_with_deposit", "monthly"];

// Party names, 주민등록번호, phone numbers, and the rent account are left out on
// purpose: they are personal data and get masked before analysis.
const blanks: ContractBlank[] = [
  {
    id: "lease-type",
    section: "header",
    label: "계약 형태",
    kind: "choice",
    options: ["보증금 있는 월세", "전세", "월세"],
    askIfEmpty: true,
  },
  {
    id: "contract-kind",
    section: "header",
    label: "계약의 종류",
    kind: "choice",
    options: [
      "신규 계약",
      "합의에 의한 재계약",
      "｢주택임대차보호법｣ 제6조의3의 계약갱신요구권 행사에 의한 갱신계약",
    ],
    askIfEmpty: true,
  },
  {
    id: "prior-terms",
    section: "header",
    label: "갱신 전 임대차계약 기간 및 금액",
    kind: "text",
    askIfEmpty: false,
  },
  { id: "address", section: "header", label: "소재지", kind: "text", askIfEmpty: true },
  { id: "land-category", section: "header", label: "토지 지목", kind: "text", askIfEmpty: false },
  { id: "land-area", section: "header", label: "토지 면적", kind: "area", askIfEmpty: false },
  {
    id: "building-use",
    section: "header",
    label: "건물 구조‧용도",
    kind: "text",
    askIfEmpty: false,
  },
  { id: "building-area", section: "header", label: "건물 면적", kind: "area", askIfEmpty: false },
  {
    id: "leased-part",
    section: "header",
    label: "임차할 부분 (동‧층‧호)",
    kind: "text",
    askIfEmpty: true,
  },
  {
    id: "leased-area",
    section: "header",
    label: "임차할 부분 면적",
    kind: "area",
    askIfEmpty: false,
  },
  {
    id: "unpaid-taxes",
    section: "header",
    label: "미납 국세･지방세",
    kind: "choice",
    options: ["없음", "있음"],
    askIfEmpty: true,
  },
  {
    id: "senior-fixed-dates",
    section: "header",
    label: "선순위 확정일자 현황",
    kind: "choice",
    options: ["해당 없음", "해당 있음"],
    askIfEmpty: true,
  },
  { id: "deposit", section: "std-1", label: "보증금", kind: "money", askIfEmpty: true },
  { id: "down-payment", section: "std-1", label: "계약금", kind: "money", askIfEmpty: true },
  { id: "interim-payment", section: "std-1", label: "중도금", kind: "money", askIfEmpty: false },
  {
    id: "interim-payment-date",
    section: "std-1",
    label: "중도금 지급일",
    kind: "date",
    askIfEmpty: false,
  },
  { id: "balance", section: "std-1", label: "잔금", kind: "money", askIfEmpty: true },
  { id: "balance-date", section: "std-1", label: "잔금 지급일", kind: "date", askIfEmpty: true },
  {
    id: "monthly-rent",
    section: "std-1",
    label: "차임(월세)",
    kind: "money",
    askIfEmpty: true,
    appliesTo: MONTHLY,
  },
  {
    id: "rent-day",
    section: "std-1",
    label: "월세 지급일 (매월)",
    kind: "day_of_month",
    askIfEmpty: true,
    appliesTo: MONTHLY,
  },
  {
    id: "maintenance-fee-total",
    section: "std-1",
    label: "관리비 총액 (정액인 경우)",
    kind: "money",
    askIfEmpty: true,
    group: "maintenance-fee",
  },
  {
    id: "maintenance-fee-breakdown",
    section: "std-1",
    label: "관리비 세부금액 (월 10만원 이상인 경우)",
    kind: "text",
    askIfEmpty: true,
    group: "maintenance-fee",
  },
  {
    id: "maintenance-fee-method",
    section: "std-1",
    label: "관리비 항목 및 산정방식 (정액이 아닌 경우)",
    kind: "text",
    askIfEmpty: true,
    group: "maintenance-fee",
  },
  { id: "handover-date", section: "std-2", label: "인도일", kind: "date", askIfEmpty: true },
  {
    id: "lease-end-date",
    section: "std-2",
    label: "임대차기간 종료일",
    kind: "date",
    askIfEmpty: true,
  },
  {
    id: "pre-move-in-repairs",
    section: "std-3",
    label: "수리 필요 시설",
    kind: "choice",
    options: ["없음", "있음"],
    askIfEmpty: true,
  },
  {
    id: "pre-move-in-repairs-detail",
    section: "std-3",
    label: "수리할 내용",
    kind: "text",
    askIfEmpty: false,
  },
  {
    id: "repair-deadline",
    section: "std-3",
    label: "수리 완료 시기",
    kind: "text",
    askIfEmpty: false,
  },
  {
    id: "repair-missed",
    section: "std-3",
    label: "약정한 수리 완료 시기까지 미수리한 경우",
    kind: "choice",
    options: ["보증금 또는 차임에서 공제", "기타"],
    askIfEmpty: false,
  },
  {
    id: "landlord-repairs",
    section: "std-4",
    label: "임대인부담 수선",
    kind: "text",
    askIfEmpty: false,
  },
  {
    id: "tenant-repairs",
    section: "std-4",
    label: "임차인부담 수선",
    kind: "text",
    askIfEmpty: false,
  },
  {
    id: "brokerage-rate",
    section: "std-12",
    label: "중개보수 요율",
    kind: "percent",
    askIfEmpty: false,
  },
  {
    id: "brokerage-fee",
    section: "std-12",
    label: "중개보수 금액",
    kind: "money",
    askIfEmpty: false,
  },
  {
    id: "brokerage-vat",
    section: "std-12",
    label: "부가가치세",
    kind: "choice",
    options: ["포함", "불포함"],
    askIfEmpty: false,
  },
  {
    id: "disclosure-date",
    section: "std-13",
    label: "중개대상물 확인‧설명서 교부일",
    kind: "date",
    askIfEmpty: false,
  },
  {
    id: "move-in-report-date",
    section: "std-special-1",
    label: "전입신고·확정일자 약정일",
    kind: "date",
    askIfEmpty: true,
  },
  {
    id: "tax-threshold",
    section: "std-special-3",
    label: "해제 기준 미납 국세･지방세 금액",
    kind: "money",
    askIfEmpty: true,
  },
  {
    id: "mediation-consent",
    section: "std-special-4",
    label: "분쟁조정 우선 신청 동의",
    kind: "choice",
    options: ["동의", "미동의"],
    askIfEmpty: false,
  },
  {
    id: "demolition-plan",
    section: "std-special-5",
    label: "철거 또는 재건축 계획",
    kind: "choice",
    options: ["없음", "있음"],
    askIfEmpty: true,
  },
  {
    id: "detail-address-consent",
    section: "std-special-6",
    label: "상세주소부여 신청 소유자 동의",
    kind: "choice",
    options: ["동의", "미동의"],
    askIfEmpty: false,
  },
  { id: "contract-date", section: "signature", label: "계약일", kind: "date", askIfEmpty: true },
];

const notices: ContractNotice[] = [
  {
    id: "std-notice-1",
    title: "대항력 및 우선변제권 확보",
    text: "① 임차인이 주택의 인도와 주민등록을 마친 때에는 그 다음날부터 제3자에게 임차권을 주장할 수 있고, 계약서에 확정일자까지 받으면 후순위권리자나 그 밖의 채권자에 우선하여 변제받을 수 있으며, 주택의 점유와 주민등록은 임대차 기간 중 계속 유지하고 있어야 합니다. ② 등기사항증명서, 미납국세·지방세, 다가구주택 확정일자 현황 등을 반드시 확인하여 선순위 권리자 및 금액을 확인하고 계약 체결여부를 결정하여야 보증금을 지킬 수 있습니다. ※ 임차인은 임대인의 동의를 받아 미납국세·지방세는 관할 세무서에서, 확정일자 현황은 관할 주민센터‧등기소에서 확인할 수 있습니다.",
  },
  {
    id: "std-notice-2",
    title: "임대차 신고의무 및 확정일자 부여 의제",
    text: "① 수도권 전역, 광역시, 세종시 및 도(道)의 시(市) 지역에서 보증금 6천만원 또는 월차임 30만원을 초과하여 주택임대차 계약을 체결(금액의 변동이 있는 재계약･갱신계약 포함)한 경우, 임대인과 임차인은 계약체결일로부터 30일 이내에 시군구청에 해당 계약을 공동(계약서를 제출하는 경우 단독신고 가능)으로 신고하여야 합니다. ② 주택임대차계약서를 제출하고 임대차 신고의 접수를 완료한 경우, 임대차 신고필증상 접수완료일에 확정일자가 부여된 것으로 간주되므로, 별도로 확정일자 부여를 신청할 필요가 없습니다.",
  },
  {
    id: "std-notice-3",
    title: "차임증액청구",
    text: "계약기간 중이나 임차인의 계약갱신요구권 행사로 인한 갱신 시 차임‧보증금을 증액하는 경우에는 기존 차임·보증금의 5%를 초과하여 증액하지 못하고, 계약체결 또는 약정한 차임 등의 증액이 있은 후 1년 이내에는 하지 못합니다.",
  },
  {
    id: "std-notice-4",
    title: "묵시적 갱신 등",
    text: "① 임대인은 임대차기간이 끝나기 6개월부터 2개월* 전까지, 임차인은 2개월 전까지 각 상대방에게 계약을 종료하겠다거나 조건을 변경하여 재계약을 하겠다는 취지의 통지를 하지 않으면 종전 임대차와 동일한 조건으로 자동 갱신됩니다. * 기존 규정은 1개월이고, ’20. 12. 10. 이후 최초로 체결되거나 갱신된 계약의 경우 2개월이 적용됩니다. ② 제1항에 따라 갱신된 임대차의 존속기간은 2년입니다. 이 경우, 임차인은 언제든지 계약을 해지할 수 있지만 임대인은 계약서 제7조의 사유 또는 임차인과의 합의가 있어야 계약을 해지할 수 있습니다.",
  },
  {
    id: "std-notice-5",
    title: "계약갱신요구 등",
    text: "① 임차인이 임대차기간이 만료되기 6개월 전부터 2개월* 전까지 사이에 계약갱신을 요구할 경우 임대인은 정당한 사유 없이 거절하지 못하고, 갱신거절 시 별지 2에 게재된 계약갱신 거절통지서 양식을 활용할 수 있습니다. * 기존 규정은 1개월이고, ’20. 12. 10. 이후 최초로 체결되거나 갱신된 계약의 경우 2개월이 적용됩니다. ② 임차인은 계약갱신요구권을 1회에 한하여 행사할 수 있고, 이 경우 갱신되는 임대차의 존속기간은 2년, 나머지 조건은 전 임대차와 동일한 조건으로 다시 계약된 것으로 봅니다. 다만, 차임과 보증금의 증액은 청구 당시의 차임 또는 보증금 액수의 100분의 5를 초과하지 아니하는 범위에서만 가능합니다. ③ 묵시적 갱신이나 합의에 의한 재계약의 경우 임차인이 갱신요구권을 사용한 것으로 볼 수 없으므로, 임차인은 주택임대차보호법에 따라 임대기간 중 1회로 한정되어 인정되는 갱신요구권을 차후에 사용할 수 있습니다.",
  },
  {
    id: "std-notice-6",
    title: "보증금액 증액시 확정일자 날인",
    text: "계약기간 중 보증금을 증액하거나, 재계약 또는 계약갱신 과정에서 보증금을 증액한 경우에는 증액된 보증금액에 대한 우선변제권을 확보하기 위하여 반드시 다시 확정일자를 받아야 합니다.",
  },
  {
    id: "std-notice-7",
    title: "주택임대차 분쟁조정",
    text: "주택임대차 관련 분쟁은 전문가로 구성된 대한법률구조공단, 한국부동산원, 한국토지주택공사, 지방자치단체에 설치된 주택임대차분쟁조정위원회에서 신속하고 효율적으로 해결할 수 있습니다.",
  },
];

export const STANDARD_CONTRACT: StandardContract = {
  edition: "2023-10",
  sourceUrl: "https://www.moj.go.kr/moj/314/subview.do",
  clauses,
  specialTerms,
  blanks,
  notices,
};

// Every ID a checklist item may cite from the standard contract.
export const STANDARD_CONTRACT_BASIS_IDS: ReadonlySet<string> = new Set([
  ...clauses.flatMap((c) => [c.id, ...c.paragraphs.map((p) => p.id)]),
  ...specialTerms.map((t) => t.id),
  ...notices.map((n) => n.id),
]);
