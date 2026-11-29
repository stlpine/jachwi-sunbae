import { z } from "zod";

export const Stage = z.enum(["before_signing", "balance_day", "move_in_day"]);
export type Stage = z.infer<typeof Stage>;

// Traffic-light label (SPEC 5.2).
export const Signal = z.enum(["red", "yellow", "green"]);
export type Signal = z.infer<typeof Signal>;

// One checklist item (SPEC 7.3, 8.3). `basis` holds statute IDs the server verifies.
export const ChecklistItem = z.object({
  stage: Stage,
  task: z.string().min(1),
  signal: Signal,
  why: z.string().min(1),
  source_clause: z.string().min(1),
  basis: z.array(z.string()),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]).nullable(),
});
export type ChecklistItem = z.infer<typeof ChecklistItem>;
