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

// The first sentence of the clause, as the source a model would quote.
const firstSentence = (text: string) =>
  (text.replace(/^제\d+조\([^)]*\)\s*/, "").match(/.+?다\./)?.[0] ?? text).trim();

function details(req: JsonCompletionRequest): ItemDetails {
  const text = req.parts.find((p) => p.type === "text");
  const requests = JSON.parse(text?.type === "text" ? text.text : "[]") as {
    clauseId: string;
    clauseText: string;
    templates: { id: string }[];
  }[];
  return {
    items: requests.flatMap((r) =>
      r.templates.map((t) => ({
        clauseId: r.clauseId,
        templateId: t.id,
        why: "이 문장 때문에 나중에 돈을 더 낼 수 있어요. 서명 전에 한 번 더 확인해 보세요.",
        sourceClause: firstSentence(r.clauseText),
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
