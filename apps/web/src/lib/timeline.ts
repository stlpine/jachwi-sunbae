import type { Stage } from "@jachwi/shared";

// The 잔금 날 / 입주 날 timeline (SPEC 7.4): when each 기본 항목 is due, and where
// today falls between the confirmed dates.

export type Moment = "before_balance" | "after_balance" | "move_in" | "first_week";

export const MOMENTS: Moment[] = ["before_balance", "after_balance", "move_in", "first_week"];

export const MOMENT_STAGE: Record<Moment, Stage> = {
  before_balance: "balance_day",
  after_balance: "balance_day",
  move_in: "move_in_day",
  first_week: "move_in_day",
};

export type Dates = { balanceDate: string | null; handoverDate: string | null };

export type Phase =
  | { name: "unknown" }
  | { name: "before_balance"; days: number }
  | { name: "balance_day"; alsoMoveIn: boolean }
  | { name: "before_move_in"; days: number }
  | { name: "move_in_day" }
  | { name: "first_week"; day: number }
  | { name: "settled" };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const isIsoDate = (s: string | null | undefined): s is string =>
  !!s && ISO_DATE.test(s) && !Number.isNaN(Date.parse(s));

// Local calendar date, so "today" flips at midnight in Korea, not UTC.
export function toIsoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

// Many 원룸 contracts pay the 잔금 and move in on the same day, so one known date
// stands in for the other.
export function phaseOn(today: string, dates: Dates): Phase {
  const balance = dates.balanceDate ?? dates.handoverDate;
  const handover = dates.handoverDate ?? dates.balanceDate;
  if (!balance || !handover) return { name: "unknown" };
  const toBalance = daysBetween(today, balance);
  if (toBalance > 0) return { name: "before_balance", days: toBalance };
  if (toBalance === 0) return { name: "balance_day", alsoMoveIn: balance === handover };
  const toHandover = daysBetween(today, handover);
  if (toHandover > 0) return { name: "before_move_in", days: toHandover };
  if (toHandover === 0) return { name: "move_in_day" };
  if (toHandover >= -7) return { name: "first_week", day: -toHandover };
  return { name: "settled" };
}

// The tab to open first.
export function phaseStage(phase: Phase): Stage {
  switch (phase.name) {
    case "unknown":
    case "before_balance":
      return "before_signing";
    case "balance_day":
      return "balance_day";
    default:
      return "move_in_day";
  }
}

// Timeline groups that are due today.
export function phaseMoments(phase: Phase): Moment[] {
  switch (phase.name) {
    case "balance_day":
      return phase.alsoMoveIn
        ? ["before_balance", "after_balance", "move_in"]
        : ["before_balance", "after_balance"];
    case "move_in_day":
      return ["move_in"];
    case "first_week":
      return ["first_week"];
    default:
      return [];
  }
}
