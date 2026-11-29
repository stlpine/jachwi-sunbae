import cors from "@fastify/cors";
import Fastify from "fastify";
import { healthRoutes } from "./routes/health.ts";

export type AppOptions = {
  corsOrigin: string | string[];
};

export function buildApp({ corsOrigin }: AppOptions) {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" });
  app.register(cors, { origin: corsOrigin });
  app.register(healthRoutes);
  return app;
}
