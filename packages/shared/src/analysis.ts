import { z } from "zod";
import { Signal, Stage } from "./checklist.ts";

// What POST /analyses returns and the web app shows.

export const BBox = z.tuple([z.number(), z.number(), z.number(), z.number()]);

export const AnalysisItem = z.object({
  id: z.string(),
  // clause: from a contract clause via the template table. The others come from rules
  // alone: an empty blank, missing content, the 관리비 rules, or a contract problem.
  origin: z.enum(["clause", "blank", "missing", "maintenance_fee", "contract"]),
  stage: Stage,
  signal: Signal,
  task: z.string(),
  why: z.string(),
  sourceClause: z.string().nullable(), // contract wording, for clause items
  basis: z.array(z.string()),
  bbox: BBox.nullable(),
  page: z.number().int().positive().nullable(),
  needsReview: z.boolean(), // shown with a "확인해 보면 좋아요" note
});
export type AnalysisItem = z.infer<typeof AnalysisItem>;

// One extracted value for the confirmation screen (SPEC 6: 확인하거나 고친다).
export const ValueCheck = z.object({
  field: z.string(),
  llm: z.union([z.number(), z.string()]).nullable(),
  ocr: z.union([z.number(), z.string()]).nullable(),
  // mismatch: show both and let the user choose.
  status: z.enum(["match", "mismatch", "unchecked", "llm_missing"]),
});
export type ValueCheck = z.infer<typeof ValueCheck>;

export const Analysis = z.object({
  // Made by the fake LLM from the sample contract, whatever was uploaded. Its boxes
  // describe the sample's layout, not the user's photo.
  sample: z.boolean().default(false),
  standardBased: z.boolean(),
  // "표준계약서와 다른 곳이 3군데 있어요" (SPEC 7.2).
  differences: z.object({ changed: z.number(), added: z.number(), missing: z.array(z.string()) }),
  values: z.array(ValueCheck),
  monthlyCost: z
    .object({ total: z.number().nullable(), sentences: z.array(z.string()) })
    .nullable(),
  items: z.array(AnalysisItem),
  // OCR lines no clause accounted for; a sign the reading missed something.
  uncoveredLines: z.number().int().nonnegative(),
});
export type Analysis = z.infer<typeof Analysis>;

// 입주 날 방 상태 점검 (SPEC 7.5, 7.6). takenAt is the server's clock at upload.
export const RoomPhoto = z.object({ id: z.string(), stepId: z.string(), takenAt: z.string() });
export type RoomPhoto = z.infer<typeof RoomPhoto>;
export const Defect = z.object({
  id: z.string(),
  stepId: z.string(),
  text: z.string(),
  urgent: z.boolean(), // 바로 고쳐야 하는 것: 보일러, 누수, 잠금장치
  createdAt: z.string(),
});
export type Defect = z.infer<typeof Defect>;
export const NewDefect = z.object({
  stepId: z.string().regex(/^[a-z-]{1,30}$/),
  text: z.string().trim().min(1).max(100),
  urgent: z.boolean(),
});
export type NewDefect = z.infer<typeof NewDefect>;

// An analysis as the server keeps it for one device (SPEC 6 가입: no accounts, a
// random ID per device). Checkmark times are the server's clock.
export const StoredAnalysis = z.object({
  id: z.string(),
  createdAt: z.string(),
  analysis: Analysis,
  // Values from the confirm screen, by field; null until confirmed.
  confirmed: z.record(z.string(), z.string()).nullable(),
  done: z.record(z.string(), z.string()), // item id -> ISO time it was checked off
  photos: z.array(RoomPhoto),
  defects: z.array(Defect),
});
export type StoredAnalysis = z.infer<typeof StoredAnalysis>;
export const StoredAnalyses = z.array(StoredAnalysis);
// PUT /analyses/:id/checks/:itemId: when it was checked off, or null when unchecked.
export const CheckResult = z.object({ doneAt: z.string().nullable() });

// Error codes POST /analyses returns as { error }. The web app owns the copy.
export const AnalysisErrorCode = z.enum([
  "no_pages",
  "unsupported_type",
  "too_large",
  "llm_unavailable", // our side: key, credit, or model problem
  "llm_busy", // the provider, or our own concurrency cap; try again shortly
  "rate_limited", // this device or network used its analyses for today
  "too_fast", // this network sent too many requests in the last minute
  "daily_limit", // the service-wide daily count or LLM budget is spent
  "not_a_contract", // no text, or text that isn't a lease
  "analysis_failed",
]);
export type AnalysisErrorCode = z.infer<typeof AnalysisErrorCode>;
