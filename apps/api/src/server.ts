import { demoResponder } from "./analysis/fake-responder.ts";
import { AnalysisPipeline } from "./analysis/pipeline.ts";
import { buildApp } from "./app.ts";
import { createLlm, type UsageSink, verifyLlm } from "./llm/index.ts";
import { FakeOcr, NoopRedactor, type OcrEngine, type Redactor } from "./ocr/engine.ts";
import { RapidOcr, RapidRedactor } from "./ocr/rapid.ts";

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

// OCR_URL points at the RapidOCR sidecar (apps/ocr). Without it OCR and masking are
// stand-ins, and unmasked contracts must not reach a real LLM, so /analyses then
// only runs with LLM_PROVIDER=fake.
const ocrUrl = process.env.OCR_URL;
const ocr: OcrEngine = ocrUrl ? new RapidOcr(ocrUrl) : new FakeOcr();
const redactor: Redactor = ocrUrl ? new RapidRedactor(ocrUrl) : new NoopRedactor();
const pipeline =
  redactor.redacts || llm.provider === "fake"
    ? new AnalysisPipeline({ ocr, redactor, llm })
    : undefined;

const app = buildApp({ corsOrigin, pipeline });
if (!pipeline) app.log.warn("POST /analyses is off: set OCR_URL or LLM_PROVIDER=fake");
// LLM_PROBE=off skips the paid startup request (offline dev).
if (process.env.LLM_PROBE !== "off") await verifyLlm(llm, app.log);
await app.listen({ host, port });
