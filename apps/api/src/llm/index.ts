import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import { ClaudeAdapter } from "./adapters/claude.ts";
import { FakeAdapter, type FakeResponder } from "./adapters/fake.ts";
import { GeminiAdapter } from "./adapters/gemini.ts";
import { OpenAIAdapter } from "./adapters/openai.ts";
import { Llm, type UsageSink } from "./llm.ts";
import { LLM_PROVIDERS, type LlmAdapter, type LlmProvider } from "./types.ts";

export type { FakeResponder } from "./adapters/fake.ts";
export { Llm, type LlmCallRecord, type UsageSink, verifyLlm } from "./llm.ts";
export * from "./types.ts";

type Env = Record<string, string | undefined>;

function requireKey(env: Env, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`${name} is required for the selected LLM provider`);
  return value;
}

function isProvider(value: string): value is LlmProvider {
  return (LLM_PROVIDERS as readonly string[]).includes(value);
}

// Per call. An analysis makes up to three calls; the browser gives up after five minutes.
const LLM_TIMEOUT_MS = 90_000;

// LLM_PROVIDER picks the adapter (gemini when unset); LLM_MODEL overrides its default model.
// onUsage receives one record per billed call. LLM_PROVIDER=fake needs a responder.
export function createLlm(env: Env = process.env, onUsage?: UsageSink, fake?: FakeResponder): Llm {
  const provider = env.LLM_PROVIDER?.trim() || "gemini";
  if (!isProvider(provider)) {
    throw new Error(`LLM_PROVIDER must be one of ${LLM_PROVIDERS.join(", ")}; got "${provider}"`);
  }
  const model = env.LLM_MODEL || undefined;

  let adapter: LlmAdapter;
  switch (provider) {
    case "claude":
      adapter = new ClaudeAdapter(
        new Anthropic({ apiKey: requireKey(env, "ANTHROPIC_API_KEY"), timeout: LLM_TIMEOUT_MS }),
        model,
      );
      break;
    case "openai":
      adapter = new OpenAIAdapter(
        new OpenAI({ apiKey: requireKey(env, "OPENAI_API_KEY"), timeout: LLM_TIMEOUT_MS }),
        model,
      );
      break;
    case "gemini":
      adapter = new GeminiAdapter(
        new GoogleGenAI({
          apiKey: requireKey(env, "GEMINI_API_KEY"),
          httpOptions: { timeout: LLM_TIMEOUT_MS },
        }),
        model,
      );
      break;
    case "fake":
      if (!fake) throw new Error("LLM_PROVIDER=fake needs a responder");
      adapter = new FakeAdapter(fake);
      break;
  }
  return new Llm(adapter, onUsage);
}
