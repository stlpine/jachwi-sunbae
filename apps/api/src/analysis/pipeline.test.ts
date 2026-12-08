import { Analysis } from "@jachwi/shared";
import { describe, expect, it } from "vitest";
import { buildContract, DEMO_CONTRACT } from "../fixtures/sample-contract.ts";
import { FakeAdapter } from "../llm/adapters/fake.ts";
import { type JsonCompletionRequest, Llm } from "../llm/index.ts";
import { FakeOcr, NoopRedactor, type Redactor } from "../ocr/engine.ts";
import type { MaskRegion } from "../ocr/pii.ts";
import type { OcrLine } from "../rules/ocr.ts";
import { demoResponder } from "./fake-responder.ts";
import { AnalysisPipeline, NotAContractError } from "./pipeline.ts";
import { SCHEMA_NAMES } from "./schemas.ts";

const PAGES = [{ mediaType: "image/jpeg" as const, base64: "AAAA" }];

function pipelineWith(override?: (req: JsonCompletionRequest) => unknown) {
  const requests: JsonCompletionRequest[] = [];
  const llm = new Llm(
    new FakeAdapter((req) => {
      requests.push(req);
      return override?.(req) ?? demoResponder(req);
    }),
  );
  return {
    pipeline: new AnalysisPipeline({ ocr: new FakeOcr(), redactor: new NoopRedactor(), llm }),
    requests,
  };
}

// The demo responder's answer for one step, edited.
const editDetails =
  (
    edit: (
      items: { clauseId: string; templateId: string; why: string; sourceClause: string }[],
    ) => unknown[],
  ) =>
  (req: JsonCompletionRequest) => {
    if (req.schemaName !== SCHEMA_NAMES.details) return undefined;
    const answer = demoResponder(req) as { items: Parameters<typeof edit>[0] };
    return { items: edit(answer.items) };
  };

describe("AnalysisPipeline", () => {
  it("turns the demo contract into a checklist", async () => {
    const result = Analysis.parse(await pipelineWith().pipeline.run(PAGES));
    expect(result).toMatchObject({
      standardBased: true,
      differences: { changed: 1, added: 2, missing: [] },
      monthlyCost: { total: 620_000 },
    });
    expect(result.values.every((v) => v.status === "match")).toBe(true);

    const byId = Object.fromEntries(result.items.map((i) => [i.id, i]));
    expect(byId["std-4:repairs-landlord"]).toMatchObject({
      origin: "clause",
      signal: "red",
      basis: ["civil-623", "std-4-3"],
      page: 3,
    });
    expect(byId["std-4:repairs-landlord"]?.bbox).not.toBeNull();
    expect(byId["std-4:repairs-landlord"]?.sourceClause).toBe(
      "보일러 등 시설물의 고장 및 수리 비용은 임차인이 부담한다.",
    );
    expect(byId["extra-1:cleaning-fee-negotiate"]).toBeDefined();
    expect(byId["maintenance-fee-breakdown"]?.origin).toBe("maintenance_fee");
    expect(byId["blank-unpaid-taxes"]?.origin).toBe("blank");
    expect(byId["missing-early-termination-terms"]?.origin).toBe("missing");
    expect(byId["extra-2:pets-ask"]?.origin).toBe("clause");
    // Unchanged standard clauses produce nothing.
    expect(result.items.some((i) => i.id.startsWith("std-9:"))).toBe(false);
  });

  it("asks about standard-form blanks only on a standard-form contract", async () => {
    const { pipeline } = pipelineWith((req) => {
      if (req.schemaName !== SCHEMA_NAMES.reading) return undefined;
      const reading = demoResponder(req) as { clauses: { id: string }[] };
      return { ...reading, clauses: reading.clauses.filter((c) => c.id.startsWith("extra-")) };
    });
    const result = Analysis.parse(await pipeline.run(PAGES));
    expect(result.standardBased).toBe(false);
    expect(result.items.some((i) => i.origin === "blank")).toBe(false);
  });

  it("keeps 청소비 items when the LLM files the clause under another type", async () => {
    // As with "중도퇴실 및 만기퇴실시 퇴실청소비 10만원": the clause is typed 중도해지.
    const { pipeline } = pipelineWith((req) => {
      if (req.schemaName !== SCHEMA_NAMES.reading) return undefined;
      const reading = demoResponder(req) as { clauses: { id: string; type: string }[] };
      return {
        ...reading,
        clauses: reading.clauses.map((c) =>
          c.id === "extra-1" ? { ...c, type: "early_termination" } : c,
        ),
      };
    });
    const ids = Analysis.parse(await pipeline.run(PAGES)).items.map((i) => i.id);
    expect(ids).toContain("extra-1:early-termination-cap");
    expect(ids).toContain("extra-1:cleaning-fee-negotiate");
  });

  it("calls it no contract when the LLM finds no clause and no amount", async () => {
    // A 신고필증 or 등기부 alone: lease words, but no lease for the LLM to read.
    const { pipeline } = pipelineWith((req) =>
      req.schemaName === SCHEMA_NAMES.reading
        ? { leaseType: null, values: [], clauses: [] }
        : undefined,
    );
    await expect(pipeline.run(PAGES)).rejects.toBeInstanceOf(NotAContractError);
  });

  it("reports how long each stage took", async () => {
    const { pipeline } = pipelineWith();
    const stages = {};
    await pipeline.run(PAGES, stages);
    expect(Object.keys(stages).sort()).toEqual(["itemsMs", "maskMs", "ocrMs", "readingMs"]);
    expect(Object.values(stages).every((ms) => typeof ms === "number" && ms >= 0)).toBe(true);
  });

  it("orders items by stage, then by signal", async () => {
    const { items } = await pipelineWith().pipeline.run(PAGES);
    const stage = { before_signing: 0, balance_day: 1, move_in_day: 2 };
    const signal = { red: 0, yellow: 1, green: 2 };
    const keys = items.map((i) => stage[i.stage] * 10 + signal[i.signal]);
    expect(keys).toEqual([...keys].sort((a, b) => a - b));
    expect(items[0]?.signal).toBe("red");
  });

  it("sends only the clauses that differ from the standard for item details", async () => {
    const { pipeline, requests } = pipelineWith();
    await pipeline.run(PAGES);
    const detailsRequest = requests.find((r) => r.schemaName === SCHEMA_NAMES.details);
    const text = detailsRequest?.parts.find((p) => p.type === "text");
    const sent = JSON.parse(text?.type === "text" ? text.text : "[]") as { clauseId: string }[];
    expect(sent.map((s) => s.clauseId)).toEqual(["std-4", "extra-1", "extra-2"]);
  });

  it("drops items quoting text the contract doesn't have, and rows the LLM made up", async () => {
    const { pipeline } = pipelineWith(
      editDetails((items) => [
        ...items.map((i) =>
          i.templateId === "cleaning-fee-negotiate"
            ? { ...i, sourceClause: "청소비는 100만원으로 한다." }
            : i,
        ),
        { ...items[0], templateId: "invented-template" },
      ]),
    );
    const ids = (await pipeline.run(PAGES)).items.map((i) => i.id);
    expect(ids).not.toContain("extra-1:cleaning-fee-negotiate");
    expect(ids.some((id) => id.includes("invented"))).toBe(false);
    expect(ids).toContain("extra-1:cleaning-fee-photo");
  });

  it("rewrites a reason that fails the tone check", async () => {
    const { pipeline, requests } = pipelineWith(
      editDetails((items) =>
        items.map((i) =>
          i.templateId === "repairs-landlord" ? { ...i, why: "이 조항은 불법입니다." } : i,
        ),
      ),
    );
    const item = (await pipeline.run(PAGES)).items.find((i) => i.id === "std-4:repairs-landlord");
    expect(requests.map((r) => r.schemaName)).toContain(SCHEMA_NAMES.rewrite);
    expect(item).toMatchObject({
      why: "서명 전에 이 문장을 한 번 더 확인해 보세요.",
      needsReview: false,
    });
  });

  it("rewrites a reason that calls the clause unlawful, even hedged", async () => {
    const { pipeline, requests } = pipelineWith(
      editDetails((items) =>
        items.map((i) =>
          i.templateId === "repairs-landlord"
            ? { ...i, why: "법에 맞지 않을 수 있는 내용이에요. 고쳐 달라고 말해 보세요." }
            : i,
        ),
      ),
    );
    const item = (await pipeline.run(PAGES)).items.find((i) => i.id === "std-4:repairs-landlord");
    expect(requests.map((r) => r.schemaName)).toContain(SCHEMA_NAMES.rewrite);
    expect(item?.why).not.toMatch(/법에 맞지/);
  });

  it("flags an item whose rewrite still fails", async () => {
    const { pipeline } = pipelineWith((req) => {
      if (req.schemaName === SCHEMA_NAMES.rewrite) {
        return { items: [{ key: "std-4:repairs-landlord", why: "여전히 무효입니다." }] };
      }
      return editDetails((items) =>
        items.map((i) =>
          i.templateId === "repairs-landlord" ? { ...i, why: "이 조항은 불법입니다." } : i,
        ),
      )(req);
    });
    const item = (await pipeline.run(PAGES)).items.find((i) => i.id === "std-4:repairs-landlord");
    expect(item).toMatchObject({ why: "이 조항은 불법입니다.", needsReview: true });
  });

  it("refuses to send unmasked pages to a real LLM", () => {
    const real = new Llm({
      provider: "claude",
      model: "claude-opus-5-5",
      completeJson: () => Promise.reject(new Error("unreachable")),
      probe: () => Promise.reject(new Error("unreachable")),
    });
    expect(
      () => new AnalysisPipeline({ ocr: new FakeOcr(), redactor: new NoopRedactor(), llm: real }),
    ).toThrow(/redactor/);
  });

  describe("with a masking redactor", () => {
    const masking = (seen: MaskRegion[][]): Redactor => ({
      redacts: true,
      redact: async (pages, regions) => {
        seen.push([...regions]);
        return pages.map((p) => ({ ...p, base64: "MASKED" }));
      },
    });
    const llmRecording = (requests: JsonCompletionRequest[]) =>
      new Llm(
        new FakeAdapter((req) => {
          requests.push(req);
          return demoResponder(req);
        }),
      );

    it("sends only masked pages, with the personal data's positions masked", async () => {
      const lines: OcrLine[] = [
        ...buildContract(DEMO_CONTRACT).lines,
        { text: "전화 010-1234-5678", page: 1, bbox: [10, 20, 200, 40] },
      ];
      const seen: MaskRegion[][] = [];
      const requests: JsonCompletionRequest[] = [];
      const pipeline = new AnalysisPipeline({
        ocr: new FakeOcr(lines),
        redactor: masking(seen),
        llm: llmRecording(requests),
      });
      await pipeline.run(PAGES);
      expect(seen[0]).toContainEqual({ page: 1, bbox: [5, 20, 205, 40] });
      const images = requests.flatMap((r) => r.parts.filter((p) => p.type === "image"));
      expect(images.length).toBeGreaterThan(0);
      expect(images.every((p) => p.type === "image" && p.base64 === "MASKED")).toBe(true);
    });

    it("stops when OCR read nothing, since nothing could be masked", async () => {
      const requests: JsonCompletionRequest[] = [];
      const pipeline = new AnalysisPipeline({
        ocr: new FakeOcr([]),
        redactor: masking([]),
        llm: llmRecording(requests),
      });
      await expect(pipeline.run(PAGES)).rejects.toBeInstanceOf(NotAContractError);
      expect(requests).toEqual([]);
    });

    it("stops before the LLM when the photo's text isn't a lease", async () => {
      const requests: JsonCompletionRequest[] = [];
      const lines: OcrLine[] = [
        "신촌역 2번 출구",
        "아메리카노 4,500원",
        "영업시간 09:00-22:00",
      ].map((text, i) => ({ text, page: 1, bbox: [0, i * 30, 300, i * 30 + 20] }));
      const pipeline = new AnalysisPipeline({
        ocr: new FakeOcr(lines),
        redactor: masking([]),
        llm: llmRecording(requests),
      });
      await expect(pipeline.run(PAGES)).rejects.toBeInstanceOf(NotAContractError);
      expect(requests).toEqual([]);
    });
  });
});
