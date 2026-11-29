import cors from "@fastify/cors";
import Fastify from "fastify";
import type { AnalysisPipeline } from "./analysis/pipeline.ts";
import { analysisRoutes } from "./routes/analyses.ts";
import { healthRoutes } from "./routes/health.ts";

export type AppOptions = {
  corsOrigin: string | string[];
  // Without one, POST /analyses is not registered.
  pipeline?: AnalysisPipeline;
};

export function buildApp({ corsOrigin, pipeline }: AppOptions) {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" });
  app.register(cors, { origin: corsOrigin });
  app.register(healthRoutes);
  if (pipeline) app.register(analysisRoutes(pipeline));
  return app;
}
