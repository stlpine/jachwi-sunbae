import multipart from "@fastify/multipart";
import type { FastifyInstance } from "fastify";
import type { AnalysisPipeline } from "../analysis/pipeline.ts";
import { LlmError } from "../llm/index.ts";
import type { PageImage } from "../ocr/engine.ts";

// POST /analyses: multipart form with one "pages" file per contract page. PDFs are
// turned into page images in the browser first (SPEC 7.1).

export const MAX_PAGES = 10;
export const MAX_PAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = new Set<PageImage["mediaType"]>(["image/jpeg", "image/png", "image/webp"]);

// Error codes the web app turns into its own copy.
export type AnalysisErrorCode =
  | "no_pages"
  | "unsupported_type"
  | "too_large"
  | "llm_unavailable" // our side: key, credit, or model problem
  | "llm_busy" // rate limited; try again shortly
  | "analysis_failed";

export function analysisRoutes(pipeline: AnalysisPipeline) {
  return async (app: FastifyInstance) => {
    await app.register(multipart, {
      limits: { files: MAX_PAGES, fileSize: MAX_PAGE_BYTES, fields: 0 },
    });

    app.post("/analyses", async (req, reply) => {
      const fail = (status: number, error: AnalysisErrorCode) => reply.code(status).send({ error });
      const pages: PageImage[] = [];
      try {
        for await (const part of req.files()) {
          if (part.fieldname !== "pages") continue;
          const mediaType = part.mimetype as PageImage["mediaType"];
          if (!IMAGE_TYPES.has(mediaType)) return fail(415, "unsupported_type");
          const buffer = await part.toBuffer();
          pages.push({ mediaType, base64: buffer.toString("base64") });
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
        return await pipeline.run(pages);
      } catch (err) {
        req.log.error({ err }, "analysis failed");
        if (err instanceof LlmError && err.code === "rate_limited") return fail(503, "llm_busy");
        if (err instanceof LlmError && ["auth", "no_credit", "bad_model"].includes(err.code)) {
          return fail(503, "llm_unavailable");
        }
        return fail(502, "analysis_failed");
      }
    });
  };
}
