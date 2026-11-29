import { type AnalysisItem, formatWon, type Stage, type ValueCheck } from "@jachwi/shared";

const DATE_FIELDS = new Set(["balanceDate", "handoverDate", "leaseEndDate"]);

export const isDateField = (field: string) => DATE_FIELDS.has(field);

// "2026-02-27" -> "2026년 2월 27일"
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return y && m && d ? `${y}년 ${m}월 ${d}일` : iso;
}

export function formatValue(field: string, value: ValueCheck["llm"]): string {
  if (value === null) return "-";
  if (typeof value === "number") return formatWon(value);
  return isDateField(field) ? formatDate(value) : value;
}

export const STAGES: Stage[] = ["before_signing", "balance_day", "move_in_day"];

export function byStage(items: readonly AnalysisItem[]): Record<Stage, AnalysisItem[]> {
  const groups: Record<Stage, AnalysisItem[]> = {
    before_signing: [],
    balance_day: [],
    move_in_day: [],
  };
  for (const item of items) groups[item.stage].push(item);
  return groups;
}
