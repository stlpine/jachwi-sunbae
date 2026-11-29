import { z } from "zod";
import { estimateCostUsd } from "./pricing.ts";
import {
  FATAL_LLM_ERRORS,
  type LlmAdapter,
  LlmError,
  type LlmErrorCode,
  type LlmPart,
  type LlmProvider,
  type LlmUsage,
} from "./types.ts";

export type GenerateRequest<T> = {
  system: string;
  parts: LlmPart[];
  schemaName: string;
  schema: z.ZodType<T>;
};

// One billed request. Retries and unusable-but-billed answers each get their own record.
export type LlmCallRecord = LlmUsage & {
  provider: LlmProvider;
  requestedModel: string;
  operation: string; // schemaName, or "probe"
  attempt: number;
  outcome: "ok" | "invalid_output" | LlmErrorCode;
  latencyMs: number;
  costUsd: number | null;
};

export type UsageSink = (record: LlmCallRecord) => void;

// Malformed or schema-invalid output gets one more try (SPEC 8.3 형식 check).
const MAX_ATTEMPTS = 2;

// The provider-neutral entry point the rest of the API uses.
export class Llm {
  readonly #adapter: LlmAdapter;
  readonly #onUsage: UsageSink;

  constructor(adapter: LlmAdapter, onUsage: UsageSink = () => {}) {
    this.#adapter = adapter;
    this.#onUsage = onUsage;
  }

  get provider(): LlmProvider {
    return this.#adapter.provider;
  }

  get model(): string {
    return this.#adapter.model;
  }

  #record(
    usage: LlmUsage,
    fields: Pick<LlmCallRecord, "operation" | "attempt" | "outcome">,
    started: number,
  ) {
    this.#onUsage({
      ...usage,
      ...fields,
      provider: this.provider,
      requestedModel: this.model,
      latencyMs: Math.round(performance.now() - started),
      costUsd: estimateCostUsd(usage, this.model),
    });
  }

  // Records the usage carried by a billed failure, then rethrows.
  async #tracked<T>(
    operation: string,
    attempt: number,
    started: number,
    fn: () => Promise<T>,
  ): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof LlmError && err.usage) {
        this.#record(err.usage, { operation, attempt, outcome: err.code }, started);
      }
      throw err;
    }
  }

  async probe(): Promise<void> {
    const started = performance.now();
    const usage = await this.#tracked("probe", 1, started, () => this.#adapter.probe());
    this.#record(usage, { operation: "probe", attempt: 1, outcome: "ok" }, started);
  }

  async generate<T>({ system, parts, schemaName, schema }: GenerateRequest<T>): Promise<T> {
    const { $schema: _, ...jsonSchema } = z.toJSONSchema(schema);
    let lastError: unknown;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const started = performance.now();
      const { text, usage } = await this.#tracked(schemaName, attempt, started, () =>
        this.#adapter.completeJson({ system, parts, schemaName, jsonSchema }),
      );
      try {
        const result = schema.parse(JSON.parse(text));
        this.#record(usage, { operation: schemaName, attempt, outcome: "ok" }, started);
        return result;
      } catch (err) {
        this.#record(usage, { operation: schemaName, attempt, outcome: "invalid_output" }, started);
        lastError = err;
      }
    }
    throw new Error(`LLM output failed validation after ${MAX_ATTEMPTS} attempts`, {
      cause: lastError,
    });
  }
}

type Logger = { info(msg: string): void; warn(msg: string): void };

// Boot check. Bad key, model, or balance throws so the server won't start;
// anything transient (network, rate limit) only warns.
export async function verifyLlm(llm: Llm, log: Logger): Promise<void> {
  try {
    await llm.probe();
    log.info(`LLM ready: ${llm.provider} / ${llm.model}`);
  } catch (err) {
    if (err instanceof LlmError && FATAL_LLM_ERRORS.has(err.code)) throw err;
    log.warn(`LLM probe failed, starting anyway: ${(err as Error).message}`);
  }
}
