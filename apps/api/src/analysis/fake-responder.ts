import { buildContract, DEMO_CONTRACT, DEMO_VALUES } from "../fixtures/sample-contract.ts";
import type { FakeResponder, JsonCompletionRequest } from "../llm/index.ts";
import { keywordTypes } from "../rules/clause-types.ts";
import type { ContractReading, ItemDetails, ItemRewrites } from "./schemas.ts";
import { SCHEMA_NAMES } from "./schemas.ts";

// Plays the LLM for LLM_PROVIDER=fake: answers each pipeline step as a careful model
// would for the demo contract that FakeOcr returns.

function reading(): ContractReading {
  const { clauses } = buildContract(DEMO_CONTRACT);
  return {
    leaseType: "monthly_with_deposit",
    values: Object.entries(DEMO_VALUES).map(([blankId, value]) => ({ blankId, value })),
    clauses: clauses.map((c) => ({ ...c, type: [...keywordTypes(c.text)][0] ?? "other" })),
  };
}

// The sentence a model would quote: the first one whose keywords say what the clause
// is about (in the demo 제4조 that is ③, the rewritten repair sentence).
function quotedSentence(text: string): string {
  const sentences = text
    .replace(/^제\d+조\([^)]*\)\s*/, "")
    .split(/(?<=다\.)\s*/)
    .map((s) => s.replace(/^[①-⑳]\s*/, "").trim())
    .filter(Boolean);
  return sentences.find((s) => keywordTypes(s).size > 0) ?? sentences[0] ?? text;
}

const WHY_BY_STAGE: Record<string, string> = {
  before_signing: "이 문장 때문에 나중에 돈을 더 낼 수 있어요. 서명 전에 한 번 더 확인해 보세요.",
  balance_day: "잔금을 내기 전에 확인해야 고쳐 달라고 말하기 쉬워요.",
  move_in_day: "입주 날 상태를 남겨 두면 나갈 때 다툴 일이 줄어요.",
};

function details(req: JsonCompletionRequest): ItemDetails {
  const text = req.parts.find((p) => p.type === "text");
  const requests = JSON.parse(text?.type === "text" ? text.text : "[]") as {
    clauseId: string;
    clauseText: string;
    templates: { id: string; stage: string }[];
  }[];
  return {
    items: requests.flatMap((r) =>
      r.templates.map((t) => ({
        clauseId: r.clauseId,
        templateId: t.id,
        why: WHY_BY_STAGE[t.stage] ?? "",
        sourceClause: quotedSentence(r.clauseText),
        basis: [],
      })),
    ),
  };
}

function rewrites(req: JsonCompletionRequest): ItemRewrites {
  const text = req.parts.find((p) => p.type === "text");
  const failing = JSON.parse(text?.type === "text" ? text.text : "[]") as { key: string }[];
  return {
    items: failing.map((f) => ({ key: f.key, why: "서명 전에 이 문장을 한 번 더 확인해 보세요." })),
  };
}

export const demoResponder: FakeResponder = (req) => {
  switch (req.schemaName) {
    case SCHEMA_NAMES.reading:
      return reading();
    case SCHEMA_NAMES.details:
      return details(req);
    case SCHEMA_NAMES.rewrite:
      return rewrites(req);
    default:
      throw new Error(`fake LLM has no answer for ${req.schemaName}`);
  }
};
