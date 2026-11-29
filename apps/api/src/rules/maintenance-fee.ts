import type { Signal, Stage } from "@jachwi/shared";
import type { BlankValues } from "./blanks.ts";
import { parseKoreanMoney } from "./numbers.ts";

// 관리비 rules (SPEC 7.2 관리비는 따로 본다). Rent increases are capped, so some
// landlords raise the fixed 관리비 instead; these keep it visible.

// The standard form asks for a per-item breakdown from this amount up.
export const BREAKDOWN_REQUIRED_FROM = 100_000;

const amountOf = (values: BlankValues, id: string) => {
  const v = values[id];
  return v ? parseKoreanMoney(v) : null;
};

// 570000 -> "57만 원", 75000 -> "7만 5,000원", 5000 -> "5,000원".
export function formatWon(won: number): string {
  const man = Math.floor(won / 10_000);
  const rest = won % 10_000;
  if (man === 0) return `${rest.toLocaleString("ko-KR")}원`;
  if (rest === 0) return `${man.toLocaleString("ko-KR")}만 원`;
  return `${man.toLocaleString("ko-KR")}만 ${rest.toLocaleString("ko-KR")}원`;
}

export type MonthlyCost = {
  rent: number | null;
  maintenanceFee: number | null; // fixed 관리비; null when it isn't fixed or unknown
  total: number | null; // rent plus fixed 관리비, when both parts are known
  sentences: string[]; // ready-to-show 해요체 copy
};

// What the tenant really pays each month, for the confirmation screen and summary.
export function monthlyCost(values: BlankValues): MonthlyCost | null {
  const rent = amountOf(values, "monthly-rent");
  const fee = amountOf(values, "maintenance-fee-total");
  if (rent === null && fee === null) return null;

  if (rent !== null && fee !== null) {
    return {
      rent,
      maintenanceFee: fee,
      total: rent + fee,
      sentences: [
        `한 달에 실제로 내는 돈은 ${formatWon(rent + fee)}이에요.`,
        `월세 ${formatWon(rent)}에 관리비 ${formatWon(fee)}이 더해져요.`,
      ],
    };
  }
  if (rent !== null) {
    return {
      rent,
      maintenanceFee: null,
      total: null,
      sentences: [
        `월세는 한 달 ${formatWon(rent)}이에요.`,
        "관리비가 한 달에 보통 얼마 나오는지 물어보세요.",
      ],
    };
  }
  return {
    rent: null,
    maintenanceFee: fee,
    total: fee,
    sentences: [`한 달에 내는 관리비는 ${formatWon(fee ?? 0)}이에요.`],
  };
}

export type RuleItem = {
  id: string;
  stage: Stage;
  signal: Signal;
  task: string;
  why: string;
  basis: string[];
  blankIds: string[]; // the contract fields the item is about, for highlighting
};

// A fixed 관리비 of 10만 원 or more with no per-item breakdown.
export function maintenanceFeeItems(values: BlankValues): RuleItem[] {
  const fee = amountOf(values, "maintenance-fee-total");
  const breakdown = values["maintenance-fee-breakdown"]?.trim();
  if (fee === null || fee < BREAKDOWN_REQUIRED_FROM || breakdown) return [];
  return [
    {
      id: "maintenance-fee-breakdown",
      stage: "before_signing",
      signal: "yellow",
      task: "관리비가 어디에 쓰이는지 계약서에 항목별로 적어 달라고 말해 보세요.",
      why: [
        `이 계약서의 관리비는 한 달 ${formatWon(fee)}이에요.`,
        "10만 원 이상이면 표준계약서에 항목별 금액을 적게 돼 있어요.",
        "적어 두면 나중에 관리비가 오를 때 무엇이 올랐는지 알 수 있어요.",
      ].join(" "),
      basis: ["std-1"],
      blankIds: ["maintenance-fee-total", "maintenance-fee-breakdown"],
    },
  ];
}
