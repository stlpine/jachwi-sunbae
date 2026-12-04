import { StoredAnalysis } from "@jachwi/shared";
import { describe, expect, it } from "vitest";
import { demoResponder } from "../analysis/fake-responder.ts";
import { AnalysisPipeline } from "../analysis/pipeline.ts";
import { buildApp } from "../app.ts";
import { FakeAdapter } from "../llm/adapters/fake.ts";
import { Llm, LlmError } from "../llm/index.ts";
import { FakeOcr, NoopRedactor } from "../ocr/engine.ts";
import { Store } from "../store/store.ts";

function appWith(respond = demoResponder) {
  const llm = new Llm(new FakeAdapter(respond));
  const pipeline = new AnalysisPipeline({ ocr: new FakeOcr(), redactor: new NoopRedactor(), llm });
  return buildApp({ corsOrigin: "http://localhost:5173", store: new Store(":memory:"), pipeline });
}

const TOKEN = "AAAAAAAAAAAAAAAAAAAAAA";

// A multipart body built by hand; Fastify's inject takes a raw payload.
function form(files: { field?: string; type: string; bytes?: number }[]) {
  const boundary = "----jachwi";
  const parts = files.map(
    (f, i) =>
      `--${boundary}\r\nContent-Disposition: form-data; name="${f.field ?? "pages"}"; filename="p${i}"\r\n` +
      `Content-Type: ${f.type}\r\n\r\n${"x".repeat(f.bytes ?? 10)}\r\n`,
  );
  return {
    payload: `${parts.join("")}--${boundary}--\r\n`,
    headers: {
      "content-type": `multipart/form-data; boundary=${boundary}`,
      authorization: `Bearer ${TOKEN}`,
    },
  };
}

describe("POST /analyses", () => {
  it("returns the saved analysis for uploaded pages", async () => {
    const res = await appWith().inject({
      method: "POST",
      url: "/analyses",
      ...form([{ type: "image/jpeg" }]),
    });
    expect(res.statusCode).toBe(200);
    const stored = StoredAnalysis.parse(res.json());
    expect(stored).toMatchObject({ confirmed: null, done: {} });
  });

  it("needs a device token", async () => {
    const { payload, headers } = form([{ type: "image/jpeg" }]);
    const res = await appWith().inject({
      method: "POST",
      url: "/analyses",
      payload,
      headers: { "content-type": headers["content-type"] },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: "no_device" });
  });

  it("rejects a request without pages", async () => {
    const res = await appWith().inject({ method: "POST", url: "/analyses", ...form([]) });
    expect(res.json()).toEqual({ error: "no_pages" });
    expect(res.statusCode).toBe(400);
  });

  it("rejects files that are not images", async () => {
    const res = await appWith().inject({
      method: "POST",
      url: "/analyses",
      ...form([{ type: "application/pdf" }]),
    });
    expect(res.statusCode).toBe(415);
    expect(res.json()).toEqual({ error: "unsupported_type" });
  });

  it("maps an LLM credit problem to a code the web app can explain", async () => {
    const app = appWith(() => {
      throw new LlmError("claude", "no_credit", "low balance");
    });
    const res = await app.inject({
      method: "POST",
      url: "/analyses",
      ...form([{ type: "image/png" }]),
    });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ error: "llm_unavailable" });
  });

  it("is not registered without a pipeline", async () => {
    const app = buildApp({ corsOrigin: "http://localhost:5173", store: new Store(":memory:") });
    const res = await app.inject({
      method: "POST",
      url: "/analyses",
      ...form([{ type: "image/jpeg" }]),
    });
    expect(res.statusCode).toBe(404);
  });
});
