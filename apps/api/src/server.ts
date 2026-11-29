import { buildApp } from "./app.ts";
import { createLlm, verifyLlm } from "./llm/index.ts";

// Vite dev server and `vite preview`.
const DEFAULT_CORS_ORIGINS = ["http://localhost:5173", "http://localhost:4173"];

// Local dev stays private; the Dockerfiles set HOST=0.0.0.0 so other containers can reach it.
const host = process.env.HOST ?? "localhost";
const port = Number(process.env.PORT ?? 3000);
const corsOrigin = process.env.CORS_ORIGIN?.split(",") ?? DEFAULT_CORS_ORIGINS;

const app = buildApp({ corsOrigin });
// Throws on an unknown provider or a missing key, before anything listens.
// Each billed call is one JSON log line with msg "llm call"; grep for it to total costs.
const llm = createLlm(process.env, (record) => app.log.info({ llm: record }, "llm call"));
// LLM_PROBE=off skips the paid startup request (offline dev).
if (process.env.LLM_PROBE !== "off") await verifyLlm(llm, app.log);
await app.listen({ host, port });
