import cors from "@fastify/cors";
import Fastify from "fastify";
import type { AnalysisPipeline } from "./analysis/pipeline.ts";
import { analysisRoutes } from "./routes/analyses.ts";
import { healthRoutes } from "./routes/health.ts";
import { recordRoutes } from "./routes/records.ts";
import { roomRoutes } from "./routes/room.ts";
import type { Store } from "./store/store.ts";

export type AppOptions = {
  corsOrigin: string | string[];
  store: Store;
  // Without one, POST /analyses is not registered.
  pipeline?: AnalysisPipeline;
};

export function buildApp({ corsOrigin, store, pipeline }: AppOptions) {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" });
  app.register(cors, { origin: corsOrigin, methods: ["GET", "POST", "PUT", "DELETE"] });
  app.register(healthRoutes);
  app.register(recordRoutes(store));
  app.register(roomRoutes(store));
  if (pipeline) app.register(analysisRoutes(pipeline, store));
  return app;
}
