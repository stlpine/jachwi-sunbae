import type { OcrDocument } from "./ocr.ts";

// Money and dates read straight from the OCR text with regexes, to cross-check what
// the LLM extracted (SPEC 8.3 숫자 교차 확인). When they disagree the user picks.

const DIGITS: Record<string, number> = {
  영: 0,
  일: 1,
  이: 2,
  삼: 3,
  사: 4,
  오: 5,
  육: 6,
  칠: 7,
  팔: 8,
  구: 9,
};
const SMALL_UNITS: Record<string, number> = { 십: 10, 백: 100, 천: 1000 };
const BIG_UNITS: Record<string, number> = { 만: 10_000, 억: 100_000_000 };

// "일천만원정", "1억 2천만원", "₩10,000,000", "50만 원" -> won. Null when it isn't money.
export function parseKoreanMoney(text: string): number | null {
  const s = text.replace(/[금정원₩\\\s,]/g, "");
  if (!/^[\d영일이삼사오육칠팔구십백천만억]+$/.test(s)) return null;
  let total = 0;
  let section = 0; // value below the current 만/억
  let num: number | null = null;
  for (const token of s.match(/\d+|./g) ?? []) {
    if (/^\d+$/.test(token)) num = Number(token);
    else if (token in DIGITS) num = DIGITS[token] ?? 0;
    else if (token in SMALL_UNITS) {
      section += (num ?? 1) * (SMALL_UNITS[token] ?? 1);
      num = null;
    } else if (token in BIG_UNITS) {
      total += (section + (num ?? 0) || 1) * (BIG_UNITS[token] ?? 1);
      section = 0;
      num = null;
    }
  }
  const value = total + section + (num ?? 0);
  return value > 0 ? value : null;
}

const DATE = /(\d{2,4})\s*[년.\-/]\s*(\d{1,2})\s*[월.\-/]\s*(\d{1,2})\s*일?/;

// "2026년 3월 2일", "2026. 3. 2.", "26.3.2" -> "2026-03-02". Null when invalid.
export function parseKoreanDate(text: string): string | null {
  const m = text.match(DATE);
  if (!m) return null;
  const year = Number(m[1]) < 100 ? 2000 + Number(m[1]) : Number(m[1]);
  const [month, day] = [Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return d.toISOString().slice(0, 10);
}

export type MoneyField = "deposit" | "downPayment" | "interimPayment" | "balance" | "monthlyRent";
export type DateField = "balanceDate" | "handoverDate" | "leaseEndDate";

export type ExtractedNumbers = Partial<Record<MoneyField, number>> &
  Partial<Record<DateField, string>> & {
    // Fields where the written-out amount and the ₩ figure disagree on the contract itself.
    amountConflicts: MoneyField[];
  };

// Labels allow OCR spacing ("잔 금"). The window after a label ends at the next label.
const MONEY_LABELS: [MoneyField, RegExp][] = [
  ["deposit", /보증금/g],
  ["downPayment", /계약금/g],
  ["interimPayment", /중도금/g],
  ["balance", /잔금/g],
  ["monthlyRent", /차임\(월세\)|차임|월세/g],
];
const ANY_LABEL = /보증금|계약금|중도금|잔금|차임|월세|관리비/;
const WINDOW = 60;

function windowAfter(text: string, end: number): string {
  const rest = text.slice(end, end + WINDOW);
  const next = rest.search(ANY_LABEL);
  return next === -1 ? rest : rest.slice(0, next);
}

// Written-out and ₩ amounts in one window, e.g. "금일천만원정(₩10,000,000)".
function readAmounts(window: string): { words: number | null; figure: number | null } {
  const figure = window.match(/[₩\\]([\d,]+)/);
  const words = window.match(/([\d영일이삼사오육칠팔구십백천만억,]+)원/);
  return {
    figure: figure?.[1] ? parseKoreanMoney(figure[1]) : null,
    words: words?.[1] ? parseKoreanMoney(words[1]) : null,
  };
}

// Reads the standard-form amount table and dates. Non-standard layouts mostly come
// back empty, which leaves the LLM values unchecked rather than wrong.
export function extractNumbers(doc: OcrDocument): ExtractedNumbers {
  const text = doc.text;
  const result: ExtractedNumbers = { amountConflicts: [] };
  for (const [field, label] of MONEY_LABELS) {
    for (const m of text.matchAll(label)) {
      const window = windowAfter(text, (m.index ?? 0) + m[0].length);
      const { words, figure } = readAmounts(window);
      const value = figure ?? words;
      if (value === null) continue;
      result[field] = value;
      if (words !== null && figure !== null && words !== figure) result.amountConflicts.push(field);
      if (field === "balance") {
        const date = parseKoreanDate(window);
        if (date) result.balanceDate = date;
      }
      break;
    }
  }
  // The 잔금 row with its label misread ("잔 금" as "z"): the form's own wording still
  // says "금 …원정 은 [date]에 지불한다", where the 중도금 row says "지불하며".
  if (result.balance === undefined) {
    const row = text.match(
      new RegExp(
        `금([\\d영일이삼사오육칠팔구십백천만억,]+)원정?(?:\\([₩\\\\][\\d,]+\\))?은(${DATE.source})에지불한다`,
      ),
    );
    const value = row?.[1] ? parseKoreanMoney(row[1]) : null;
    if (row?.[2] && value !== null) {
      result.balance = value;
      result.balanceDate = parseKoreanDate(row[2]) ?? undefined;
    }
  }
  // 제2조: "...상태로 2026년 3월 2일까지 임차인에게 인도하고, ... 인도일로부터 2028년 3월 1일까지".
  // OCR misreads 인도일 now and then ("인로일") and leaves stray marks before 까지.
  const handover = text.match(new RegExp(`상태로(${DATE.source})까지`));
  if (handover?.[1]) result.handoverDate = parseKoreanDate(handover[1]) ?? undefined;
  const leaseEnd = text.match(new RegExp(`일로부터\\D?(${DATE.source})(?:\\(\\d+개월\\))?.?까지`));
  if (leaseEnd?.[1]) result.leaseEndDate = parseKoreanDate(leaseEnd[1]) ?? undefined;
  return result;
}

export type FieldCheck<T> = {
  field: MoneyField | DateField;
  llm: T | null;
  ocr: T | null;
  // mismatch: show both and let the user choose. unchecked: OCR found nothing.
  status: "match" | "mismatch" | "unchecked" | "llm_missing";
};

export type LlmNumbers = Partial<Record<MoneyField, number | null>> &
  Partial<Record<DateField, string | null>>;

export function crossCheckNumbers(
  llm: LlmNumbers,
  ocr: ExtractedNumbers,
): FieldCheck<number | string>[] {
  const fields: (MoneyField | DateField)[] = [
    "deposit",
    "downPayment",
    "interimPayment",
    "balance",
    "monthlyRent",
    "balanceDate",
    "handoverDate",
    "leaseEndDate",
  ];
  return fields.flatMap((field) => {
    const a = llm[field] ?? null;
    const b = ocr[field] ?? null;
    if (a === null && b === null) return [];
    const status =
      b === null ? "unchecked" : a === null ? "llm_missing" : a === b ? "match" : "mismatch";
    return [{ field, llm: a, ocr: b, status }];
  });
}
