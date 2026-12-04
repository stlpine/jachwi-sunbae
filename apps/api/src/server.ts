import { demoResponder } from "./analysis/fake-responder.ts";
import { AnalysisPipeline } from "./analysis/pipeline.ts";
import { buildApp } from "./app.ts";
import { createLlm, type UsageSink, verifyLlm } from "./llm/index.ts";
import { FakeOcr, NoopRedactor, type OcrEngine, type Redactor } from "./ocr/engine.ts";
import { RapidOcr, RapidRedactor } from "./ocr/rapid.ts";
import { Guard, limitsFromEnv } from "./security/guard.ts";
import { Store } from "./store/store.ts";

// Vite dev server and `vite preview`.
const DEFAULT_CORS_ORIGINS = ["http://localhost:5173", "http://localhost:4173"];

// Local dev stays private; the Dockerfiles set HOST=0.0.0.0 so other containers can reach it.
const host = process.env.HOST ?? "localhost";
const port = Number(process.env.PORT ?? 3000);
const corsOrigin = process.env.CORS_ORIGIN?.split(",") ?? DEFAULT_CORS_ORIGINS;

// The Dockerfiles set DATA_DIR=/data (a volume); local dev keeps it in apps/api/data.
const store = Store.open(process.env.DATA_DIR ?? "data");

// Each billed call is one JSON log line with msg "llm call", and its cost goes to the
// database, where the daily budget (LIMIT_DAILY_BUDGET_USD) is checked.
const logUsage: UsageSink = (record) => {
  app.log.info({ llm: record }, "llm call");
  store.recordLlmCost(record.operation, record.model, record.costUsd);
  if (record.costUsd === null)
    app.log.warn({ model: record.model }, "no price for this model; budget can't count it");
};
// Throws on an unknown provider or a missing key, before anything listens.
const llm = createLlm(process.env, logUsage, demoResponder);

// OCR_URL points at the RapidOCR sidecar (apps/ocr). The fake LLM always answers
// with the sample contract, so it pairs with the sample OCR, whatever is uploaded.
// Without OCR_URL a real LLM gets no pipeline: unmasked contracts never leave.
const realOcr = process.env.OCR_URL && llm.provider !== "fake" ? process.env.OCR_URL : null;
const ocr: OcrEngine = realOcr ? new RapidOcr(realOcr) : new FakeOcr();
const redactor: Redactor = realOcr ? new RapidRedactor(realOcr) : new NoopRedactor();
const pipeline =
  redactor.redacts || llm.provider === "fake"
    ? new AnalysisPipeline({ ocr, redactor, llm })
    : undefined;

// TRUST_PROXY=1 behind Caddy (deploy/compose.yaml): the client is one hop back.
const proxyHops = /^\d+$/.test(process.env.TRUST_PROXY ?? "") ? Number(process.env.TRUST_PROXY) : 0;
const guard = new Guard(store, limitsFromEnv(process.env));
const app = buildApp({ corsOrigin, store, guard, pipeline, proxyHops });
app.log.info({ llm: llm.provider, ocr: ocr.name, limits: guard.limits }, "analysis setup");
if (!pipeline) app.log.warn("POST /analyses is off: set OCR_URL or LLM_PROVIDER=fake");
// LLM_PROBE=off skips the paid startup request (offline dev).
if (process.env.LLM_PROBE !== "off") await verifyLlm(llm, app.log);
await app.listen({ host, port });
