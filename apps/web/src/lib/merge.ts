import type { AnalysisItem, Signal } from "@jachwi/shared";

// One card per task within a stage (SPEC 7.3): two clauses can lead to the same thing
// to do, and each keeps its own sentence and reason inside the card. Cards come
// strongest signal first; the sort is stable, so ties keep contract order.
export type MergedItem = {
  ids: string[];
  task: string;
  signal: Signal;
  needsReview: boolean;
  basis: string[];
  items: AnalysisItem[];
};

const RANK: Record<Signal, number> = { red: 0, yellow: 1, green: 2 };

export function mergeByTask(items: readonly AnalysisItem[]): MergedItem[] {
  const groups = new Map<string, AnalysisItem[]>();
  for (const item of items) {
    const key = `${item.stage}\n${item.task}`;
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return [...groups.values()]
    .map((group) => ({
      ids: group.map((i) => i.id),
      task: group[0]?.task ?? "",
      signal: group.map((i) => i.signal).sort((a, b) => RANK[a] - RANK[b])[0] ?? "green",
      needsReview: group.some((i) => i.needsReview),
      basis: [...new Set(group.flatMap((i) => i.basis))],
      items: group,
    }))
    .sort((a, b) => RANK[a.signal] - RANK[b.signal]);
}
