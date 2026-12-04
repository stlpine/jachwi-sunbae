import { expect, it } from "vitest";
import { buildApp } from "./app.ts";
import { Store } from "./store/store.ts";

it("GET /health returns ok", async () => {
  const app = buildApp({ corsOrigin: "http://localhost:5173", store: new Store(":memory:") });
  const res = await app.inject({ method: "GET", url: "/health" });
  expect(res.statusCode).toBe(200);
  expect(res.json()).toEqual({ ok: true });
});
