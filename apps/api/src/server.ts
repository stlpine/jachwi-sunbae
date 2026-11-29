import { buildApp } from "./app.ts";

// Vite dev server and `vite preview`.
const DEFAULT_CORS_ORIGINS = ["http://localhost:5173", "http://localhost:4173"];

// Local dev stays private; the Dockerfiles set HOST=0.0.0.0 so other containers can reach it.
const host = process.env.HOST ?? "localhost";
const port = Number(process.env.PORT ?? 3000);
const corsOrigin = process.env.CORS_ORIGIN?.split(",") ?? DEFAULT_CORS_ORIGINS;

const app = buildApp({ corsOrigin });
await app.listen({ host, port });
