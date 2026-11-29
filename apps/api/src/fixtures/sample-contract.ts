import type { ParsedClause } from "@jachwi/shared";
import { STANDARD_CONTRACT } from "@jachwi/shared/reference";
import type { OcrLine } from "../rules/ocr.ts";

// A filled-in 표준계약서 for tests: OCR-like lines (wrapped, with fake boxes) plus the
// clauses a well-behaved LLM would return. Options change one thing at a time.
export type ContractOptions = {
  replace?: Record<string, string>; // standard paragraph or special-term id -> new text
  drop?: string[]; // standard clause or special-term ids to leave out
  extraSpecialTerms?: string[];
  amountTable?: string[]; // replaces the 제1조 amount lines
};

const FILLS: [RegExp, string][] = [
  [/상태로 년 월 일까지/, "상태로 2026년 2월 27일까지"],
  [/인도일로부터 년 월 일까지/, "인도일로부터 2028년 2월 26일까지"],
  [/가액의 %인 원\(□ 부가가치세 포함/, "가액의 0.4%인 400,000원(■ 부가가치세 포함"],
  [/첨부하여 년 월 일/, "첨부하여 2026년 2월 20일"],
  [/_+년 _+월 _+일까지/, "2026년 2월 27일까지"],
  [/_+원을/, "1,000,000원을"],
  [/\( □ 동의 □ 미동의\)/, "( ■ 동의 □ 미동의)"],
  [/\( □ 없음 □ 있음/, "( ■ 없음 □ 있음"],
];
const fill = (text: string) => FILLS.reduce((t, [re, v]) => t.replace(re, v), text);

export const DEFAULT_AMOUNT_TABLE = [
  "보증금 금 일천만원정(₩10,000,000)",
  "계약금 금 일백만원정(₩1,000,000)은 계약시에 지불하고 영수함.",
  "중도금 금 원정(₩ )은 년 월 일에 지불하며",
  "잔 금 금 구백만원정(₩9,000,000)은 2026년 2월 27일에 지불한다",
  "차임(월세) 금 오십만원정은 매월 25일에 지불한다",
  "관리비 (정액인 경우) 총액 금 칠만원정(₩70,000)",
];

const HEADER = [
  "주택임대차표준계약서 ■보증금 있는 월세 □전세 □월세",
  "임대인과 임차인은 아래와 같이 임대차 계약을 체결한다",
  "[임차주택의 표시] 소재지 서울특별시 관악구 신림로 123, 301호",
  "건물 구조·용도 철근콘크리트 다가구주택 면적 23㎡",
  "계약의종류 ■ 신규 계약 □ 합의에 의한 재계약",
];
const FOOTER = [
  "본 계약을 증명하기 위하여 계약 당사자가 이의 없음을 확인하고 각각 서명·날인 후",
  "2026년 2월 20일",
];

const CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩";

// Splits long text the way a phone scan wraps it, at spaces near the width.
function wrap(text: string, width = 38): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if (current && current.length + w.length + 1 > width) {
      lines.push(current);
      current = w;
    } else current = current ? `${current} ${w}` : w;
  }
  if (current) lines.push(current);
  return lines;
}

export function buildContract(options: ContractOptions = {}) {
  const { replace = {}, drop = [], extraSpecialTerms = [] } = options;
  const clauses: ParsedClause[] = [];
  const text: string[] = [...HEADER, "[계약내용]"];

  for (const c of STANDARD_CONTRACT.clauses) {
    if (drop.includes(c.id)) continue;
    const body = c.paragraphs
      .map((p) => {
        const t = fill(replace[p.id] ?? p.text);
        return p.number ? `${CIRCLED[p.number - 1]} ${t}` : t;
      })
      .join(" ");
    const clauseText = `제${c.number}조(${c.title}) ${body}`;
    clauses.push({ id: c.id, kind: "clause", text: clauseText, type: "other" });
    text.push(clauseText);
    if (c.number === 1) text.push(...(options.amountTable ?? DEFAULT_AMOUNT_TABLE));
  }

  text.push("[특약사항]");
  const specials = [
    ...STANDARD_CONTRACT.specialTerms
      .filter((t) => !drop.includes(t.id))
      .map((t) => ({ id: t.id, text: fill(replace[t.id] ?? t.text) })),
    ...extraSpecialTerms.map((t, i) => ({ id: `extra-${i + 1}`, text: t })),
  ];
  for (const s of specials) {
    clauses.push({ id: s.id, kind: "special_term", text: s.text, type: "other" });
    text.push(s.text);
  }
  text.push(...FOOTER);

  const lines: OcrLine[] = text.flatMap(wrap).map((t, i) => ({
    text: t,
    page: Math.floor(i / 40) + 1,
    bbox: [60, 80 + (i % 40) * 32, 940, 80 + (i % 40) * 32 + 28],
  }));
  return { lines, clauses };
}

// The contract the fake OCR and fake LLM describe: a rewritten repair clause, a 12만 원
// fixed 관리비 with no breakdown, and two added special terms, so most rules fire.
export const DEMO_CONTRACT: ContractOptions = {
  replace: { "std-4-3": "보일러 등 시설물의 고장 및 수리 비용은 임차인이 부담한다." },
  extraSpecialTerms: ["퇴실 시 청소비 30만원은 임차인이 부담한다.", "반려동물은 키울 수 없다."],
  amountTable: [
    ...DEFAULT_AMOUNT_TABLE.slice(0, 5),
    "관리비 (정액인 경우) 총액 금 십이만원정(₩120,000)",
  ],
};

// The values a careful reader would take from DEMO_CONTRACT, keyed by blank id.
export const DEMO_VALUES: Record<string, string | null> = {
  "lease-type": "보증금 있는 월세",
  "contract-kind": "신규 계약",
  address: "서울특별시 관악구 신림로 123",
  "leased-part": "301호",
  "unpaid-taxes": null,
  "senior-fixed-dates": null,
  deposit: "10000000",
  "down-payment": "1000000",
  balance: "9000000",
  "balance-date": "2026-02-27",
  "monthly-rent": "500000",
  "rent-day": "25",
  "maintenance-fee-total": "120000",
  "handover-date": "2026-02-27",
  "lease-end-date": "2028-02-26",
  "pre-move-in-repairs": "없음",
  "move-in-report-date": "2026-02-27",
  "tax-threshold": "1000000",
  "demolition-plan": "없음",
  "contract-date": "2026-02-20",
};
