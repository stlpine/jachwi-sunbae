import { StoredAnalysis } from "@jachwi/shared";
import { describe, expect, it } from "vitest";
import { demoResponder } from "../analysis/fake-responder.ts";
import { AnalysisPipeline } from "../analysis/pipeline.ts";
import { buildApp } from "../app.ts";
import { jpegHeader, pngHeader } from "../fixtures/images.ts";
import { FakeAdapter } from "../llm/adapters/fake.ts";
import { Llm, LlmError } from "../llm/index.ts";
import { FakeOcr, NoopRedactor } from "../ocr/engine.ts";
import { DEFAULT_LIMITS, Guard, type Limits } from "../security/guard.ts";
import { Store } from "../store/store.ts";

function appWith(respond = demoResponder) {
  const llm = new Llm(new FakeAdapter(respond));
  const pipeline = new AnalysisPipeline({ ocr: new FakeOcr(), redactor: new NoopRedactor(), llm });
  return buildApp({ corsOrigin: "http://localhost:5173", store: new Store(":memory:"), pipeline });
}

const TOKEN = "AAAAAAAAAAAAAAAAAAAAAA";

// A multipart body built by hand; Fastify's inject takes a raw payload.
function form(files: { field?: string; type: string; body?: Buffer }[]) {
  const boundary = "----jachwi";
  const parts = files.map((f, i) =>
    Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${f.field ?? "pages"}"; filename="p${i}"\r\n` +
          `Content-Type: ${f.type}\r\n\r\n`,
      ),
      f.body ?? jpegHeader(),
      Buffer.from("\r\n"),
    ]),
  );
  return {
    payload: Buffer.concat([...parts, Buffer.from(`--${boundary}--\r\n`)]),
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

  it("reuses the sample contract's result, and only for ?sample=1", async () => {
    let calls = 0;
    const app = appWith((req) => {
      calls += 1;
      return demoResponder(req);
    });
    const post = (url: string) =>
      app.inject({ method: "POST", url, ...form([{ type: "image/jpeg" }]) });
    expect((await post("/analyses?sample=1")).statusCode).toBe(200);
    const first = calls;
    const again = await post("/analyses?sample=1");
    expect(again.statusCode).toBe(200);
    expect(calls).toBe(first);
    await post("/analyses");
    expect(calls).toBeGreaterThan(first);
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
      ...form([{ type: "application/pdf", body: Buffer.from("%PDF-1.7 not an image") }]),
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
      ...form([{ type: "image/png", body: pngHeader() }]),
    });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ error: "llm_unavailable" });
  });

  it("tells the web app when the upload is not a contract", async () => {
    const app = appWith((req) =>
      req.schemaName === "contract_reading"
        ? { leaseType: null, values: [], clauses: [] }
        : demoResponder(req),
    );
    const res = await app.inject({
      method: "POST",
      url: "/analyses",
      ...form([{ type: "image/png", body: pngHeader() }]),
    });
    expect(res.statusCode).toBe(422);
    expect(res.json()).toEqual({ error: "not_a_contract" });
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

describe("POST /analyses limits", () => {
  function limitedApp(limits: Partial<Limits>, proxyHops = 0) {
    const store = new Store(":memory:");
    const llm = new Llm(new FakeAdapter(demoResponder));
    const pipeline = new AnalysisPipeline({
      ocr: new FakeOcr(),
      redactor: new NoopRedactor(),
      llm,
    });
    const guard = new Guard(store, { ...DEFAULT_LIMITS, ...limits });
    return buildApp({ corsOrigin: "http://localhost:5173", store, guard, pipeline, proxyHops });
  }
  const post = (app: ReturnType<typeof buildApp>, extra: Record<string, string> = {}) => {
    const { payload, headers } = form([{ type: "image/jpeg" }]);
    return app.inject({
      method: "POST",
      url: "/analyses",
      payload,
      headers: { ...headers, ...extra },
    });
  };

  it("refuses a device past its daily analyses, before reading the upload", async () => {
    const app = limitedApp({ analysesPerDevice: 1 });
    expect((await post(app)).statusCode).toBe(200);
    const res = await post(app);
    expect(res.statusCode).toBe(429);
    expect(res.json()).toEqual({ error: "rate_limited" });
  });

  // Not the daily message: a classroom on one Wi-Fi address can trip this for a minute.
  it("answers too_fast past the per-minute request limit", async () => {
    const app = limitedApp({ requestsPerMinute: 1 });
    await post(app);
    const res = await post(app, { authorization: `Bearer ${"E".repeat(22)}` });
    expect(res.statusCode).toBe(429);
    expect(res.json()).toEqual({ error: "too_fast" });
  });

  it("refuses everyone once the service's daily limit is reached", async () => {
    const app = limitedApp({ analysesPerDay: 1 });
    await post(app);
    const res = await post(app, { authorization: `Bearer ${"B".repeat(22)}` });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ error: "daily_limit" });
  });

  it("uses the forwarded address only behind a trusted proxy", async () => {
    const direct = limitedApp({ analysesPerIp: 1 });
    await post(direct, { "x-forwarded-for": "9.9.9.1" });
    // Without a trusted proxy the header is ignored: still the same client.
    const spoofed = await post(direct, {
      "x-forwarded-for": "9.9.9.2",
      authorization: `Bearer ${"C".repeat(22)}`,
    });
    expect(spoofed.statusCode).toBe(429);

    const proxied = limitedApp({ analysesPerIp: 1 }, 1);
    await post(proxied, { "x-forwarded-for": "9.9.9.1" });
    const otherClient = await post(proxied, {
      "x-forwarded-for": "9.9.9.2",
      authorization: `Bearer ${"D".repeat(22)}`,
    });
    expect(otherClient.statusCode).toBe(200);
  });

  it("refuses an image too large to decode safely", async () => {
    const app = limitedApp({});
    const { payload, headers } = form([{ type: "image/png", body: pngHeader(60_000, 60_000) }]);
    const res = await app.inject({ method: "POST", url: "/analyses", payload, headers });
    expect(res.statusCode).toBe(413);
    expect(res.json()).toEqual({ error: "too_large" });
  });

  it("hides internal error messages", async () => {
    const app = limitedApp({});
    app.get("/boom", async () => {
      throw new Error("secret detail /data/jachwi.db");
    });
    const res = await app.inject({ method: "GET", url: "/boom" });
    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain("secret");
  });
});
