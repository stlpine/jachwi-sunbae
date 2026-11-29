// "fake" answers from a function; see adapters/fake.ts.
export const LLM_PROVIDERS = ["claude", "openai", "gemini", "fake"] as const;
export type LlmProvider = (typeof LLM_PROVIDERS)[number];

export type ImageMediaType = "image/jpeg" | "image/png" | "image/webp";

export type LlmPart =
  | { type: "text"; text: string }
  | { type: "image"; mediaType: ImageMediaType; base64: string };

// What every adapter receives: a plain JSON Schema, already converted from Zod.
export type JsonCompletionRequest = {
  system: string;
  parts: LlmPart[];
  schemaName: string;
  jsonSchema: Record<string, unknown>;
};

// Billed tokens for one request, normalized across providers.
// inputTokens excludes cache reads and writes; outputTokens includes reasoning.
export type LlmUsage = {
  model: string; // the model that actually served it (can differ after a fallback)
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
};

export type LlmCompletion = { text: string; usage: LlmUsage };

// One per provider. Returns the raw JSON text; parsing and validation live in Llm.
export interface LlmAdapter {
  readonly provider: LlmProvider;
  readonly model: string;
  completeJson(req: JsonCompletionRequest): Promise<LlmCompletion>;
  // Smallest real request: proves the key, model, and balance all work.
  probe(): Promise<LlmUsage>;
}

export type LlmErrorCode =
  | "auth" // key missing, invalid, or lacking permission
  | "no_credit" // balance or quota used up
  | "bad_model" // model name not found for this key
  | "rate_limited"
  | "refused"
  | "bad_output" // truncated, empty, or blocked output
  | "unavailable"; // network, timeout, or provider-side error

// Config problems that retrying won't fix; the server refuses to start on these.
export const FATAL_LLM_ERRORS: ReadonlySet<LlmErrorCode> = new Set([
  "auth",
  "no_credit",
  "bad_model",
]);

export class LlmError extends Error {
  readonly provider: LlmProvider;
  readonly code: LlmErrorCode;
  // Set when the provider answered (and billed) but the output was unusable.
  readonly usage: LlmUsage | undefined;

  constructor(
    provider: LlmProvider,
    code: LlmErrorCode,
    message: string,
    options?: ErrorOptions & { usage?: LlmUsage },
  ) {
    super(`[${provider}] ${code}: ${message}`, options);
    this.name = "LlmError";
    this.provider = provider;
    this.code = code;
    this.usage = options?.usage;
  }
}

// Runs an SDK call and turns errors the adapter recognizes into LlmError.
export async function withLlmErrors<T>(
  provider: LlmProvider,
  classify: (err: unknown) => LlmErrorCode | null,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const code = classify(err);
    if (!code) throw err;
    throw new LlmError(provider, code, (err as Error).message, { cause: err });
  }
}
