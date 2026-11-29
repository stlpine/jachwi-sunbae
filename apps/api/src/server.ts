import { demoResponder } from "./analysis/fake-responder.ts";
import { AnalysisPipeline } from "./analysis/pipeline.ts";
import { buildApp } from "./app.ts";
import { createLlm, type UsageSink, verifyLlm } from "./llm/index.ts";
import { FakeOcr, NoopRedactor } from "./ocr/engine.ts";

// Vite dev server and `vite preview`.
const DEFAULT_CORS_ORIGINS = ["http://localhost:5173", "http://localhost:4173"];

// Local dev stays private; the Dockerfiles set HOST=0.0.0.0 so other containers can reach it.
const host = process.env.HOST ?? "localhost";
const port = Number(process.env.PORT ?? 3000);
const corsOrigin = process.env.CORS_ORIGIN?.split(",") ?? DEFAULT_CORS_ORIGINS;

// Each billed call is one JSON log line with msg "llm call"; grep for it to total costs.
const logUsage: UsageSink = (record) => app.log.info({ llm: record }, "llm call");
// Throws on an unknown provider or a missing key, before anything listens.
const llm = createLlm(process.env, logUsage, demoResponder);

// OCR and masking are stand-ins until RapidOCR is wired up, and unmasked contracts
// must not reach a real LLM. So /analyses only runs with LLM_PROVIDER=fake for now.
const ocr = new FakeOcr();
const redactor = new NoopRedactor();
const pipeline =
  redactor.redacts || llm.provider === "fake"
    ? new AnalysisPipeline({ ocr, redactor, llm })
    : undefined;

const app = buildApp({ corsOrigin, pipeline });
if (!pipeline) app.log.warn("POST /analyses is off: it needs OCR masking or LLM_PROVIDER=fake");
// LLM_PROBE=off skips the paid startup request (offline dev).
if (process.env.LLM_PROBE !== "off") await verifyLlm(llm, app.log);
await app.listen({ host, port });
