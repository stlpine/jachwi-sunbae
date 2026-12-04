import type { Analysis, Defect } from "@jachwi/shared";
import { ROOM_STEPS, type RoomStep } from "@/copy";

// Which room check steps apply to this contract, and how far the user got.

export const roomItemId = (stepId: string) => `room-${stepId}`;

export function stepsFor(analysis: Analysis): RoomStep[] {
  return ROOM_STEPS.filter(
    (s) => !s.fromTemplate || analysis.items.some((i) => i.id.endsWith(`:${s.fromTemplate}`)),
  );
}

// The contract sentence behind a contract-only step, to show on that step.
export function sourceFor(analysis: Analysis, step: RoomStep): string | null {
  if (!step.fromTemplate) return null;
  const item = analysis.items.find((i) => i.id.endsWith(`:${step.fromTemplate}`));
  return item?.sourceClause ?? null;
}

export function checkedSteps(steps: readonly RoomStep[], done: ReadonlyMap<string, string>) {
  return steps.filter((s) => done.has(roomItemId(s.id))).length;
}

// "보일러: 난방이 안 돼요", urgent ones apart (SPEC 7.6).
export function splitDefects(steps: readonly RoomStep[], defects: readonly Defect[]) {
  const zone = (id: string) => steps.find((s) => s.id === id)?.zone ?? id;
  const label = (d: Defect) => `${zone(d.stepId)}: ${d.text}`;
  return {
    urgent: defects.filter((d) => d.urgent).map(label),
    other: defects.filter((d) => !d.urgent).map(label),
  };
}
