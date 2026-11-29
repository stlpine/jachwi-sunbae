import type { LlmUsage } from "./types.ts";

// USD per 1M tokens. Claude prices are from Anthropic's model list (2026-11);
// the OpenAI and Gemini rows are unverified, so check them before trusting costs.
type Price = { input: number; output: number; cacheRead: number; cacheWrite: number };

const PRICES: Record<string, Price> = {
  "claude-fable-5-2": { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  "gpt-5": { input: 1.25, output: 10, cacheRead: 0.125, cacheWrite: 1.25 },
  "gemini-2.5-pro": { input: 1.25, output: 10, cacheRead: 0.31, cacheWrite: 1.25 },
  fake: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
};

// Returns null for models missing from the table; token counts are still logged.
// Prices the served model, falling back to the requested one (OpenAI reports dated
// snapshot names like gpt-5-2025-08-07).
export function estimateCostUsd(usage: LlmUsage, requestedModel: string): number | null {
  const price = PRICES[usage.model] ?? PRICES[requestedModel];
  if (!price) return null;
  const total =
    usage.inputTokens * price.input +
    usage.cacheReadTokens * price.cacheRead +
    usage.cacheWriteTokens * price.cacheWrite +
    usage.outputTokens * price.output;
  return total / 1_000_000;
}
