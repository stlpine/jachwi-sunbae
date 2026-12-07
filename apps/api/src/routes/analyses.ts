import multipart from "@fastify/multipart";
import type { AnalysisErrorCode } from "@jachwi/shared";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { type AnalysisPipeline, NotAContractError, type StageTimes } from "../analysis/pipeline.ts";
import { SampleCache } from "../analysis/sample-cache.ts";
import { LlmError } from "../llm/index.ts";
import type { PageImage } from "../ocr/engine.ts";
import type { Guard, Refusal } from "../security/guard.ts";
import { checkUpload } from "../security/image-check.ts";
import type { Store } from "../store/store.ts";
import { requireDevice } from "./device.ts";

// POST /analyses: multipart form with one "pages" file per contract page. PDFs are
// turned into page images in the browser first (SPEC 7.1). ?sample=1 marks the sample
// contract's fixed pages, whose result is reused.

export const MAX_PAGES = 10;
export const MAX_PAGE_BYTES = 10 * 1024 * 1024;

// Refusals the web app explains; too_many never happens for analyses.
export const REFUSAL_STATUS: Record<Refusal, number> = {
  rate_limited: 429,
  daily_limit: 503,
  llm_busy: 503,
  too_many: 409,
};

export function analysisRoutes(pipeline: AnalysisPipeline, store: Store, guard: Guard) {
  const samples = new SampleCache();
  return async (app: FastifyInstance) => {
    await app.register(multipart, {
      limits: { files: MAX_PAGES, fileSize: MAX_PAGE_BYTES, fields: 0 },
    });

    app.post("/analyses", async (req, reply) => {
      const device = requireDevice(req, reply);
      if (!device) return reply;
      const fail = (status: number, error: AnalysisErrorCode) => reply.code(status).send({ error });
      // Before reading the upload, so a refused request costs nothing.
      const admission = guard.admitAnalysis(device, req.ip);
      if (!admission.ok) {
        return fail(REFUSAL_STATUS[admission.code], admission.code as AnalysisErrorCode);
      }
      try {
        const sample = (req.query as { sample?: string } | undefined)?.sample === "1";
        return await analyze(req, fail, device, sample);
      } finally {
        admission.release();
      }
    });

    async function analyze(
      req: FastifyRequest,
      fail: (status: number, error: AnalysisErrorCode) => FastifyReply,
      device: string,
      sample: boolean,
    ) {
      const pages: PageImage[] = [];
      try {
        for await (const part of req.files()) {
          if (part.fieldname !== "pages") continue;
          const buffer = await part.toBuffer();
          // The real type and size from the bytes; the declared type is the client's word.
          const check = checkUpload(buffer);
          if (!check.ok) return fail(check.error === "too_large" ? 413 : 415, check.error);
          pages.push({ mediaType: check.info.type, base64: buffer.toString("base64") });
        }
      } catch (err) {
        if (err instanceof app.multipartErrors.RequestFileTooLargeError)
          return fail(413, "too_large");
        if (err instanceof app.multipartErrors.FilesLimitError) return fail(413, "too_large");
        if (err instanceof app.multipartErrors.InvalidMultipartContentTypeError) {
          return fail(400, "no_pages");
        }
        throw err;
      }
      if (pages.length === 0) return fail(400, "no_pages");

      try {
        const started = performance.now();
        const stages: StageTimes = {};
        let cached = sample;
        const run = () => {
          cached = false;
          return pipeline.run(pages, stages);
        };
        const analysis = sample
          ? await samples.get(SampleCache.key(pages, pipeline.model), run)
          : await run();
        req.log.info(
          {
            timing: {
              ...stages,
              totalMs: Math.round(performance.now() - started),
              pages: pages.length,
              cached,
            },
          },
          "analysis timing",
        );
        return store.addAnalysis(device, analysis);
      } catch (err) {
        if (err instanceof NotAContractError) {
          req.log.info("upload is not a lease contract");
          return fail(422, "not_a_contract");
        }
        req.log.error({ err }, "analysis failed");
        if (err instanceof LlmError && err.code === "rate_limited") return fail(503, "llm_busy");
        if (err instanceof LlmError && ["auth", "no_credit", "bad_model"].includes(err.code)) {
          return fail(503, "llm_unavailable");
        }
        return fail(502, "analysis_failed");
      }
    }
  };
}
