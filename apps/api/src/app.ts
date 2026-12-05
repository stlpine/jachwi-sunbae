import cors from "@fastify/cors";
import Fastify, { type FastifyError } from "fastify";
import type { AnalysisPipeline } from "./analysis/pipeline.ts";
import { analysisRoutes } from "./routes/analyses.ts";
import { healthRoutes } from "./routes/health.ts";
import { recordRoutes } from "./routes/records.ts";
import { roomRoutes } from "./routes/room.ts";
import { Guard, RequestRate } from "./security/guard.ts";
import type { Store } from "./store/store.ts";

export type AppOptions = {
  corsOrigin: string | string[];
  store: Store;
  guard?: Guard;
  // Proxies in front (Caddy: 1). Their X-Forwarded-For entries are trusted, so req.ip is
  // the client. 0 by default, since a client could otherwise claim any address.
  proxyHops?: number;
  // Without one, POST /analyses is not registered.
  pipeline?: AnalysisPipeline;
};

export function buildApp({ corsOrigin, store, guard, pipeline, proxyHops = 0 }: AppOptions) {
  const app = Fastify({
    logger: process.env.NODE_ENV !== "test",
    // Hop 0 is the peer that connected (Caddy); trusting it reads the address it forwarded.
    trustProxy: (_address: string, hop: number) => hop < proxyHops,
  });
  const limits = guard ?? new Guard(store);
  const rate = new RequestRate(limits.limits.requestsPerMinute);

  app.addHook("onRequest", async (req, reply) => {
    if (req.url === "/health") return;
    if (!rate.allow(req.ip)) return reply.code(429).send({ error: "too_fast" });
  });
  // Clients get a code, never an internal message; the details go to the log.
  app.setErrorHandler((err: FastifyError, req, reply) => {
    const status = err.statusCode ?? 500;
    if (status >= 500) req.log.error({ err }, "request failed");
    return reply.code(status).send({ error: status >= 500 ? "server_error" : "bad_request" });
  });

  app.register(cors, { origin: corsOrigin, methods: ["GET", "POST", "PUT", "DELETE"] });
  app.register(healthRoutes);
  app.register(recordRoutes(store));
  app.register(roomRoutes(store, limits));
  if (pipeline) app.register(analysisRoutes(pipeline, store, limits));
  return app;
}
