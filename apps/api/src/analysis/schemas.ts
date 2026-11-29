import { ParsedClause } from "@jachwi/shared";
import { LeaseType } from "@jachwi/shared/reference";
import { z } from "zod";

// What the pipeline asks the LLM for. No open-ended records: OpenAI's strict mode
// needs every object's keys spelled out, so maps are lists of pairs.

// Step 1 (SPEC 8.2 조항 읽기, 값 뽑기): read the masked pages.
export const ContractReading = z.object({
  leaseType: LeaseType.nullable(),
  values: z.array(z.object({ blankId: z.string(), value: z.string().nullable() })),
  clauses: z.array(ParsedClause),
});
export type ContractReading = z.infer<typeof ContractReading>;

// Step 2 (항목 생성): fill in the details of fixed item templates.
export const ItemDetails = z.object({
  items: z.array(
    z.object({
      clauseId: z.string(),
      templateId: z.string(),
      why: z.string().min(1),
      sourceClause: z.string().min(1), // the exact contract sentence the item is about
      basis: z.array(z.string()),
    }),
  ),
});
export type ItemDetails = z.infer<typeof ItemDetails>;

// Step 3 (톤 검수): rewrite reasons the tone checker rejected.
export const ItemRewrites = z.object({
  items: z.array(z.object({ key: z.string(), why: z.string().min(1) })),
});
export type ItemRewrites = z.infer<typeof ItemRewrites>;

export const SCHEMA_NAMES = {
  reading: "contract_reading",
  details: "item_details",
  rewrite: "item_rewrite",
} as const;
