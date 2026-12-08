import {
  type Analysis,
  type AnalysisItem,
  type ClauseType,
  checkItemTone,
  type ParsedClause,
  type ToneIssue,
} from "@jachwi/shared";
import type { Llm, LlmPart } from "../llm/index.ts";
import type { OcrEngine, PageImage, Redactor } from "../ocr/engine.ts";
import { findPii, maskRegions } from "../ocr/pii.ts";
import {
  alsoTypes,
  amountConflictItems,
  basisCandidates,
  compareToStandard,
  crossCheckNumbers,
  emptyBlankItems,
  extractNumbers,
  findEmptyBlanks,
  findUncoveredLines,
  keywordTypes,
  type LlmNumbers,
  looksLikeLease,
  maintenanceFeeItems,
  missingContentItems,
  monthlyCost,
  OcrDocument,
  parseKoreanDate,
  parseKoreanMoney,
  type RuleItem,
  removedSpecialTermItems,
  templatesFor,
  validateItem,
} from "../rules/index.ts";
import {
  type DetailRequest,
  describeIssues,
  detailsPrompt,
  readingPrompt,
  rewritePrompt,
} from "./prompts.ts";
import { ContractReading, ItemDetails, ItemRewrites, SCHEMA_NAMES } from "./schemas.ts";

// Contract photos in, checklist out (SPEC 8.2). OCR and the LLM do the reading; every
// decision about what goes on the checklist is made by the rules in ../rules.

// The upload holds no lease: a photo without text, or text that isn't a contract.
export class NotAContractError extends Error {
  constructor() {
    super("no lease contract in the upload");
  }
}

export type PipelineDeps = { ocr: OcrEngine; redactor: Redactor; llm: Llm };

// Wall time per step of one analysis; itemsMs covers the details call and any rewrite.
export type StageTimes = Partial<Record<"ocrMs" | "maskMs" | "readingMs" | "itemsMs", number>>;

export class AnalysisPipeline {
  readonly #deps: PipelineDeps;

  constructor(deps: PipelineDeps) {
    // Unmasked contracts may only go to the fake LLM, which never leaves the server.
    if (!deps.redactor.redacts && deps.llm.provider !== "fake") {
      throw new Error("a real LLM needs a redactor that masks personal data");
    }
    this.#deps = deps;
  }

  // Which model answers; part of the sample cache key.
  get model(): string {
    return `${this.#deps.llm.provider}/${this.#deps.llm.model}`;
  }

  // stages, if given, receives how long each step took in milliseconds.
  async run(pages: readonly PageImage[], stages: StageTimes = {}): Promise<Analysis> {
    const { ocr, redactor, llm } = this.#deps;
    const timed = async <T>(stage: keyof StageTimes, fn: () => Promise<T>): Promise<T> => {
      const started = performance.now();
      try {
        return await fn();
      } finally {
        stages[stage] = Math.round(performance.now() - started);
      }
    };
    const lines = await timed("ocrMs", () => ocr.recognize(pages));
    const doc = new OcrDocument(lines);
    // With nothing read there is nothing to find personal data in, and with no lease
    // words it isn't a lease: either way, don't send the pages (SPEC 8.3).
    if (lines.length === 0 || !looksLikeLease(doc.text)) throw new NotAContractError();
    const masked = await timed("maskMs", () =>
      redactor.redact(pages, maskRegions(lines, findPii(lines))),
    );
    const imageParts: LlmPart[] = masked.map((p) => ({
      type: "image",
      mediaType: p.mediaType,
      base64: p.base64,
    }));

    const reading = await timed("readingMs", () =>
      llm.generate({
        system: readingPrompt(),
        parts: [...imageParts, { type: "text", text: "Read this contract." }],
        schemaName: SCHEMA_NAMES.reading,
        schema: ContractReading,
      }),
    );
    // Lease words but no lease, such as a 신고필증 or 등기부 on its own.
    const nothingRead = reading.values.every((v) => v.value === null || v.value === "");
    if (reading.clauses.length === 0 && nothingRead) throw new NotAContractError();
    const values = Object.fromEntries(reading.values.map((v) => [v.blankId, v.value]));
    const diff = compareToStandard(reading.clauses);

    // Only clauses that differ from the standard get items; unchanged ones stay 🟢
    // and folded (SPEC 7.2). A non-standard contract has every clause read.
    const statusById = new Map(diff.clauses.map((c) => [c.clauseId, c.status]));
    const focus = reading.clauses.filter(
      (c) => !diff.standardBased || statusById.get(c.id) !== "unchanged",
    );
    const clauseItems = await timed("itemsMs", () => this.#clauseItems(focus, doc));

    const types = new Set<ClauseType>(
      reading.clauses.flatMap((c) => [c.type, ...keywordTypes(c.text)]),
    );
    const numbers = extractNumbers(doc);
    const ruleItems: [AnalysisItem["origin"], RuleItem[]][] = [
      ["contract", amountConflictItems(numbers.amountConflicts)],
      ["contract", removedSpecialTermItems(diff.missing, diff.standardBased)],
      ["maintenance_fee", maintenanceFeeItems(values)],
      // Blanks are positions on the standard form (SPEC 8.3 빈칸 확인); other forms lack them.
      [
        "blank",
        diff.standardBased ? emptyBlankItems(findEmptyBlanks(values, reading.leaseType)) : [],
      ],
      ["missing", missingContentItems({ types })],
    ];

    const cost = monthlyCost(values);
    return {
      sample: llm.provider === "fake",
      standardBased: diff.standardBased,
      differences: {
        changed: diff.clauses.filter((c) => c.status === "changed").length,
        added: diff.clauses.filter((c) => c.status === "added").length,
        missing: diff.missing,
      },
      values: crossCheckNumbers(llmNumbers(values), numbers),
      monthlyCost: cost && { total: cost.total, sentences: cost.sentences },
      items: sortItems([
        ...clauseItems,
        ...ruleItems.flatMap(([origin, items]) => items.map((i) => fromRuleItem(i, origin))),
      ]),
      uncoveredLines: findUncoveredLines(
        doc,
        reading.clauses.map((c) => c.text),
      ).length,
    };
  }

  // Template table -> LLM fills details -> validate -> tone check -> one rewrite.
  async #clauseItems(clauses: readonly ParsedClause[], doc: OcrDocument): Promise<AnalysisItem[]> {
    const typed = clauses.map((c) => ({
      clause: c,
      types: [...new Set([effectiveType(c), ...alsoTypes(c.text)])],
    }));
    const requests: DetailRequest[] = typed.flatMap(({ clause, types }) => {
      const templates = types.flatMap(templatesFor);
      if (templates.length === 0) return [];
      return [
        {
          clauseId: clause.id,
          clauseText: clause.text,
          templates: templates.map((t) => ({ id: t.id, stage: t.stage, task: t.task })),
          basisIds: [...new Set(types.flatMap(basisCandidates))],
        },
      ];
    });
    if (requests.length === 0) return [];

    const details = await this.#deps.llm.generate({
      system: detailsPrompt(requests),
      parts: [{ type: "text", text: JSON.stringify(requests.map(({ basisIds: _, ...r }) => r)) }],
      schemaName: SCHEMA_NAMES.details,
      schema: ItemDetails,
    });

    const items: { key: string; item: AnalysisItem; tone: ToneIssue[] }[] = [];
    for (const d of details.items) {
      const entry = typed.find((t) => t.clause.id === d.clauseId);
      const template = entry?.types.flatMap(templatesFor).find((t) => t.id === d.templateId);
      if (!entry || !template) continue; // the LLM may not add rows (SPEC 8.3)
      const checked = validateItem(
        {
          stage: template.stage,
          task: template.task,
          signal: template.signal,
          why: d.why,
          source_clause: d.sourceClause,
          // Template basis is curated; the LLM can only add to it.
          basis: [...new Set([...template.basis, ...d.basis])],
          bbox: null,
        },
        { doc, clauseType: template.type, clauseText: entry.clause.text },
      );
      if (checked.drop) continue;
      const key = `${d.clauseId}:${d.templateId}`;
      const item: AnalysisItem = {
        id: key,
        origin: "clause",
        stage: checked.item.stage,
        signal: checked.item.signal,
        task: checked.item.task,
        why: checked.item.why,
        sourceClause: checked.item.source_clause,
        basis: checked.item.basis,
        bbox: checked.item.bbox,
        page: checked.page,
        needsReview: checked.needsReview,
      };
      items.push({ key, item, tone: checkItemTone(item, { generated: true }) });
    }
    await this.#rewrite(items.filter((i) => i.tone.length > 0));
    return items.map((i) => i.item);
  }

  // SPEC 8.2 톤 검수: only the failing items go back, once. Still failing: flag them.
  async #rewrite(failing: { key: string; item: AnalysisItem; tone: ToneIssue[] }[]) {
    if (failing.length === 0) return;
    const rewrites = await this.#deps.llm.generate({
      system: rewritePrompt(),
      parts: [
        {
          type: "text",
          text: JSON.stringify(
            failing.map((f) => ({ key: f.key, why: f.item.why, problems: describeIssues(f.tone) })),
          ),
        },
      ],
      schemaName: SCHEMA_NAMES.rewrite,
      schema: ItemRewrites,
    });
    for (const f of failing) {
      const why = rewrites.items.find((r) => r.key === f.key)?.why;
      if (why && checkItemTone({ task: f.item.task, why }, { generated: true }).length === 0) {
        f.item.why = why;
      } else f.item.needsReview = true;
    }
  }
}

// The LLM's type, or the keyword type when the LLM said "other" and the keywords
// point to exactly one type.
function effectiveType(clause: ParsedClause): ClauseType {
  if (clause.type !== "other") return clause.type;
  const found = [...keywordTypes(clause.text)];
  return found.length === 1 && found[0] ? found[0] : "other";
}

const MONEY_FIELDS = {
  deposit: "deposit",
  downPayment: "down-payment",
  interimPayment: "interim-payment",
  balance: "balance",
  monthlyRent: "monthly-rent",
} as const;
const DATE_FIELDS = {
  balanceDate: "balance-date",
  handoverDate: "handover-date",
  leaseEndDate: "lease-end-date",
} as const;

function llmNumbers(values: Record<string, string | null>): LlmNumbers {
  const out: LlmNumbers = {};
  for (const [field, id] of Object.entries(MONEY_FIELDS)) {
    const v = values[id];
    out[field as keyof typeof MONEY_FIELDS] = v ? parseKoreanMoney(v) : null;
  }
  for (const [field, id] of Object.entries(DATE_FIELDS)) {
    const v = values[id];
    out[field as keyof typeof DATE_FIELDS] = v ? parseKoreanDate(v) : null;
  }
  return out;
}

function fromRuleItem(item: RuleItem, origin: AnalysisItem["origin"]): AnalysisItem {
  return {
    id: item.id,
    origin,
    stage: item.stage,
    signal: item.signal,
    task: item.task,
    why: item.why,
    sourceClause: null,
    basis: item.basis,
    bbox: null,
    page: null,
    needsReview: false,
  };
}

const STAGE_ORDER = { before_signing: 0, balance_day: 1, move_in_day: 2 };
const SIGNAL_ORDER = { red: 0, yellow: 1, green: 2 };

function sortItems(items: AnalysisItem[]): AnalysisItem[] {
  return [...items].sort(
    (a, b) =>
      STAGE_ORDER[a.stage] - STAGE_ORDER[b.stage] ||
      SIGNAL_ORDER[a.signal] - SIGNAL_ORDER[b.signal],
  );
}
