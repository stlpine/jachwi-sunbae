import Anthropic from "@anthropic-ai/sdk";
import { ApiError, type GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ClaudeAdapter } from "./adapters/claude.ts";
import { GeminiAdapter } from "./adapters/gemini.ts";
import { OpenAIAdapter } from "./adapters/openai.ts";
import {
  createLlm,
  Llm,
  type LlmAdapter,
  type LlmCallRecord,
  LlmError,
  type LlmPart,
  type LlmUsage,
  verifyLlm,
} from "./index.ts";

const Answer = z.object({ city: z.string() });
const parts: LlmPart[] = [
  { type: "image", mediaType: "image/png", base64: "AAAA" },
  { type: "text", text: "어느 도시예요?" },
];
const request = { system: "sys", parts, schemaName: "answer", schema: Answer };
// 1M input + 1M output on Opus 5.5 = $4 + $20.
const usage: LlmUsage = {
  model: "claude-opus-5-5",
  inputTokens: 1_000_000,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  outputTokens: 1_000_000,
};

function fakeAdapter(...outputs: string[]): LlmAdapter & { calls: unknown[] } {
  const calls: unknown[] = [];
  return {
    provider: "claude",
    model: "test-model",
    calls,
    async completeJson(req) {
      calls.push(req);
      const next = outputs.shift();
      if (next === undefined) throw new Error("no more outputs");
      return { text: next, usage };
    },
    async probe() {
      return usage;
    },
  };
}

describe("Llm", () => {
  it("returns validated output and passes a JSON Schema without $schema", async () => {
    const adapter = fakeAdapter('{"city":"서울"}');
    await expect(new Llm(adapter).generate(request)).resolves.toEqual({ city: "서울" });
    expect(adapter.calls[0]).toMatchObject({
      schemaName: "answer",
      jsonSchema: { type: "object", required: ["city"] },
    });
    expect(adapter.calls[0]).not.toHaveProperty("jsonSchema.$schema");
  });

  it("retries once on invalid output", async () => {
    const adapter = fakeAdapter("not json", '{"city":"부산"}');
    await expect(new Llm(adapter).generate(request)).resolves.toEqual({ city: "부산" });
    expect(adapter.calls).toHaveLength(2);
  });

  it("gives up after two invalid outputs", async () => {
    const adapter = fakeAdapter('{"town":"x"}', '{"town":"y"}');
    await expect(new Llm(adapter).generate(request)).rejects.toThrow(/failed validation/);
  });
});

describe("createLlm", () => {
  it("defaults to Gemini", () => {
    const llm = createLlm({ GEMINI_API_KEY: "k" });
    expect([llm.provider, llm.model]).toEqual(["gemini", "gemini-3.8-flash"]);
  });

  it("selects the provider and model from env", () => {
    const llm = createLlm({ LLM_PROVIDER: "gemini", LLM_MODEL: "m", GEMINI_API_KEY: "k" });
    expect([llm.provider, llm.model]).toEqual(["gemini", "m"]);
  });

  it("rejects unknown providers and missing keys", () => {
    expect(() => createLlm({ LLM_PROVIDER: "mistral" })).toThrow(/LLM_PROVIDER/);
    expect(() => createLlm({ LLM_PROVIDER: "openai" })).toThrow(/OPENAI_API_KEY/);
  });
});

const jsonReq = { system: "sys", parts, schemaName: "answer", jsonSchema: { type: "object" } };

describe("ClaudeAdapter", () => {
  it("maps parts and reads the text block", async () => {
    const create = vi.fn().mockResolvedValue({
      model: "claude-opus-5-5",
      stop_reason: "end_turn",
      content: [{ type: "text", text: "{}" }],
      usage: {
        input_tokens: 10,
        output_tokens: 5,
        cache_read_input_tokens: 3,
        cache_creation_input_tokens: null,
      },
    });
    const client = { beta: { messages: { create } } } as unknown as Anthropic;
    await expect(new ClaudeAdapter(client).completeJson(jsonReq)).resolves.toEqual({
      text: "{}",
      usage: {
        model: "claude-opus-5-5",
        inputTokens: 10,
        cacheReadTokens: 3,
        cacheWriteTokens: 0,
        outputTokens: 5,
      },
    });
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      system: "sys",
      fallbacks: "default",
      messages: [
        {
          content: [
            { type: "image", source: { type: "base64", media_type: "image/png", data: "AAAA" } },
            { type: "text", text: "어느 도시예요?" },
          ],
        },
      ],
      output_config: { format: { type: "json_schema", schema: { type: "object" } } },
    });
  });

  it("throws on refusal and keeps the billed usage", async () => {
    const create = vi.fn().mockResolvedValue({
      model: "claude-opus-5-5",
      stop_reason: "refusal",
      content: [],
      usage: { input_tokens: 10, output_tokens: 1 },
    });
    const client = { beta: { messages: { create } } } as unknown as Anthropic;
    await expect(new ClaudeAdapter(client).completeJson(jsonReq)).rejects.toMatchObject({
      code: "refused",
      usage: { inputTokens: 10, outputTokens: 1 },
    });
  });
});

describe("OpenAIAdapter", () => {
  it("maps parts and reads output_text", async () => {
    const create = vi.fn().mockResolvedValue({
      model: "gpt-5-2025-08-07",
      status: "completed",
      output: [],
      output_text: "{}",
      usage: { input_tokens: 100, output_tokens: 20, input_tokens_details: { cached_tokens: 40 } },
    });
    const client = { responses: { create } } as unknown as OpenAI;
    const { text, usage } = await new OpenAIAdapter(client).completeJson(jsonReq);
    expect(text).toBe("{}");
    expect(usage).toMatchObject({ inputTokens: 60, cacheReadTokens: 40, outputTokens: 20 });
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      instructions: "sys",
      input: [
        {
          content: [
            { type: "input_image", image_url: "data:image/png;base64,AAAA" },
            { type: "input_text", text: "어느 도시예요?" },
          ],
        },
      ],
      text: { format: { type: "json_schema", name: "answer", strict: true } },
    });
  });
});

describe("GeminiAdapter", () => {
  it("treats a client-side timeout as unavailable", async () => {
    const timeout = Object.assign(new Error("timed out"), { name: "TimeoutError" });
    const client = {
      models: { generateContent: vi.fn().mockRejectedValue(timeout) },
    } as unknown as GoogleGenAI;
    await expect(new GeminiAdapter(client).completeJson(jsonReq)).rejects.toMatchObject({
      code: "unavailable",
    });
  });

  it("maps parts and reads text", async () => {
    const generateContent = vi.fn().mockResolvedValue({
      candidates: [{ finishReason: "STOP" }],
      text: "{}",
      usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 30 },
    });
    const client = { models: { generateContent } } as unknown as GoogleGenAI;
    const { text, usage } = await new GeminiAdapter(client).completeJson(jsonReq);
    expect(text).toBe("{}");
    expect(usage).toMatchObject({ model: "gemini-3.8-flash", inputTokens: 100, outputTokens: 50 });
    expect(generateContent.mock.calls[0]?.[0]).toMatchObject({
      contents: [
        {
          parts: [
            { inlineData: { mimeType: "image/png", data: "AAAA" } },
            { text: "어느 도시예요?" },
          ],
        },
      ],
      config: {
        systemInstruction: "sys",
        responseJsonSchema: { type: "object" },
        thinkingConfig: { thinkingLevel: "LOW" },
      },
    });
  });
});

const headers = new Headers();

describe("error classification", () => {
  it("maps an Anthropic billing_error to no_credit", async () => {
    const err = Anthropic.APIError.generate(
      400,
      { type: "error", error: { type: "billing_error", message: "low balance" } },
      undefined,
      headers,
    );
    const create = vi.fn().mockRejectedValue(err);
    const client = { messages: { create } } as unknown as Anthropic;
    await expect(new ClaudeAdapter(client).probe()).rejects.toMatchObject({ code: "no_credit" });
  });

  it("maps an Anthropic authentication_error to auth", async () => {
    const err = Anthropic.APIError.generate(
      401,
      { type: "error", error: { type: "authentication_error", message: "bad key" } },
      undefined,
      headers,
    );
    const create = vi.fn().mockRejectedValue(err);
    const client = { messages: { create } } as unknown as Anthropic;
    await expect(new ClaudeAdapter(client).probe()).rejects.toMatchObject({ code: "auth" });
  });

  it("maps OpenAI insufficient_quota to no_credit and a plain 429 to rate_limited", async () => {
    const quota = OpenAI.APIError.generate(
      429,
      { error: { code: "insufficient_quota", message: "q" } },
      undefined,
      headers,
    );
    const limit = OpenAI.APIError.generate(
      429,
      { error: { message: "slow down" } },
      undefined,
      headers,
    );
    const create = vi.fn().mockRejectedValueOnce(quota).mockRejectedValueOnce(limit);
    const adapter = new OpenAIAdapter({ responses: { create } } as unknown as OpenAI);
    await expect(adapter.probe()).rejects.toMatchObject({ code: "no_credit" });
    await expect(adapter.probe()).rejects.toMatchObject({ code: "rate_limited" });
  });

  it("maps a Gemini 404 to bad_model", async () => {
    const generateContent = vi.fn().mockRejectedValue(new ApiError({ status: 404, message: "nf" }));
    const client = { models: { generateContent } } as unknown as GoogleGenAI;
    await expect(new GeminiAdapter(client).probe()).rejects.toMatchObject({ code: "bad_model" });
  });

  it("passes unrecognized errors through unchanged", async () => {
    const boom = new TypeError("boom");
    const generateContent = vi.fn().mockRejectedValue(boom);
    const client = { models: { generateContent } } as unknown as GoogleGenAI;
    await expect(new GeminiAdapter(client).probe()).rejects.toBe(boom);
  });
});

describe("verifyLlm", () => {
  const log = () => ({ info: vi.fn(), warn: vi.fn() });
  const llmThatFails = (err: unknown) => {
    const adapter = fakeAdapter();
    adapter.probe = () => Promise.reject(err);
    return new Llm(adapter);
  };

  it("logs ready when the probe succeeds", async () => {
    const logger = log();
    await verifyLlm(new Llm(fakeAdapter()), logger);
    expect(logger.info).toHaveBeenCalledWith("LLM ready: claude / test-model");
  });

  it("throws on fatal errors", async () => {
    const err = new LlmError("claude", "no_credit", "low balance");
    await expect(verifyLlm(llmThatFails(err), log())).rejects.toBe(err);
  });

  it("only warns on transient errors", async () => {
    const logger = log();
    await verifyLlm(llmThatFails(new LlmError("claude", "rate_limited", "slow")), logger);
    expect(logger.warn).toHaveBeenCalledOnce();
  });
});

describe("usage records", () => {
  const collect = () => {
    const records: LlmCallRecord[] = [];
    return { records, sink: (r: LlmCallRecord) => records.push(r) };
  };

  it("records every attempt with its outcome and cost", async () => {
    const { records, sink } = collect();
    await new Llm(fakeAdapter("not json", '{"city":"부산"}'), sink).generate(request);
    expect(records.map((r) => [r.attempt, r.outcome, r.costUsd])).toEqual([
      [1, "invalid_output", 24],
      [2, "ok", 24],
    ]);
    expect(records[0]).toMatchObject({ provider: "claude", operation: "answer" });
  });

  it("records billed failures before rethrowing", async () => {
    const { records, sink } = collect();
    const adapter = fakeAdapter();
    adapter.completeJson = () =>
      Promise.reject(new LlmError("claude", "refused", "declined", { usage }));
    await expect(new Llm(adapter, sink).generate(request)).rejects.toThrow(/refused/);
    expect(records).toMatchObject([{ outcome: "refused", attempt: 1 }]);
  });

  it("records the probe and leaves cost null for unpriced models", async () => {
    const { records, sink } = collect();
    const adapter = fakeAdapter();
    adapter.probe = async () => ({ ...usage, model: "some-new-model" });
    await new Llm(adapter, sink).probe();
    expect(records).toMatchObject([{ operation: "probe", outcome: "ok", costUsd: null }]);
  });
});
