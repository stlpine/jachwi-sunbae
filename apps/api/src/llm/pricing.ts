import type { LlmUsage } from "./types.ts";

// USD per 1M tokens, checked against each provider's price page on 2026-12-05.
// Gemini Flash rows are the 2026 rates; Google doubles them on 2027-01-01.
// Gemini reports no cache writes (implicit caching), so its cacheWrite is unused.
type Price = { input: number; output: number; cacheRead: number; cacheWrite: number };

const PRICES: Record<string, Price> = {
  "claude-fable-5-2": { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  "gpt-5": { input: 1.25, output: 10, cacheRead: 0.125, cacheWrite: 1.25 },
  "gemini-3.8-flash": { input: 0.75, output: 3.75, cacheRead: 0.075, cacheWrite: 0.75 },
  "gemini-3.5-flash-lite": { input: 0.3, output: 2.5, cacheRead: 0.03, cacheWrite: 0.3 },
  "gemini-4-hydrogen": { input: 1.5, output: 7.5, cacheRead: 0.075, cacheWrite: 1.5 },
  "gemini-4-neon": { input: 3, output: 15, cacheRead: 0.15, cacheWrite: 3 },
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
