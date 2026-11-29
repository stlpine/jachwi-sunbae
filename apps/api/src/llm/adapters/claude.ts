import Anthropic from "@anthropic-ai/sdk";
import {
  type JsonCompletionRequest,
  type LlmAdapter,
  type LlmCompletion,
  LlmError,
  type LlmErrorCode,
  type LlmPart,
  type LlmUsage,
  withLlmErrors,
} from "../types.ts";

export const CLAUDE_DEFAULT_MODEL = "claude-opus-5-5";

// Models that accept server-side refusal fallbacks.
const FALLBACK_MODELS = new Set([
  "claude-fable-5-2",
  "claude-fable-5-1",
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-sonnet-5-5",
]);

function toContentBlock(part: LlmPart): Anthropic.Beta.BetaContentBlockParam {
  if (part.type === "text") return { type: "text", text: part.text };
  return {
    type: "image",
    source: { type: "base64", media_type: part.mediaType, data: part.base64 },
  };
}

type ClaudeResponse = {
  model: string;
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_read_input_tokens: number | null;
    cache_creation_input_tokens: number | null;
  };
};

function toUsage({ model, usage }: ClaudeResponse): LlmUsage {
  return {
    model,
    inputTokens: usage.input_tokens,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
    outputTokens: usage.output_tokens,
  };
}

function classify(err: unknown): LlmErrorCode | null {
  if (err instanceof Anthropic.APIConnectionError) return "unavailable";
  if (!(err instanceof Anthropic.APIError)) return null;
  switch (err.type) {
    case "billing_error":
      return "no_credit";
    case "authentication_error":
    case "permission_error":
      return "auth";
    case "not_found_error":
      return "bad_model";
    case "rate_limit_error":
      return "rate_limited";
    default:
      return "unavailable";
  }
}

export class ClaudeAdapter implements LlmAdapter {
  readonly provider = "claude";
  readonly model: string;
  readonly #client: Anthropic;

  constructor(client: Anthropic, model = CLAUDE_DEFAULT_MODEL) {
    this.#client = client;
    this.model = model;
  }

  async completeJson(req: JsonCompletionRequest): Promise<LlmCompletion> {
    const useFallbacks = FALLBACK_MODELS.has(this.model);
    const res = await withLlmErrors(this.provider, classify, () =>
      this.#client.beta.messages.create({
        model: this.model,
        max_tokens: 16000,
        system: req.system,
        messages: [{ role: "user", content: req.parts.map(toContentBlock) }],
        output_config: {
          effort: "high",
          format: { type: "json_schema", schema: req.jsonSchema },
        },
        ...(useFallbacks && {
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default" as const,
        }),
      }),
    );

    const usage = toUsage(res);
    if (res.stop_reason === "refusal") {
      throw new LlmError(this.provider, "refused", "declined", { usage });
    }
    if (res.stop_reason === "max_tokens") {
      throw new LlmError(this.provider, "bad_output", "output truncated", { usage });
    }

    const text = res.content
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("");
    if (!text) throw new LlmError(this.provider, "bad_output", "empty response", { usage });
    return { text, usage };
  }

  async probe(): Promise<LlmUsage> {
    const res = await withLlmErrors(this.provider, classify, () =>
      this.#client.messages.create({
        model: this.model,
        max_tokens: 16,
        output_config: { effort: "low" },
        messages: [{ role: "user", content: "ping" }],
      }),
    );
    return toUsage(res);
  }
}
