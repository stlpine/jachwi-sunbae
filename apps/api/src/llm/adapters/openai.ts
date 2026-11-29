import OpenAI from "openai";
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

export const OPENAI_DEFAULT_MODEL = "gpt-5";

function toInputContent(part: LlmPart): OpenAI.Responses.ResponseInputContent {
  if (part.type === "text") return { type: "input_text", text: part.text };
  return {
    type: "input_image",
    image_url: `data:${part.mediaType};base64,${part.base64}`,
    detail: "high",
  };
}

// OpenAI's input_tokens includes cached and cache-written tokens; split them out.
function toUsage(res: OpenAI.Responses.Response): LlmUsage {
  const u = res.usage;
  const cacheRead = u?.input_tokens_details?.cached_tokens ?? 0;
  const cacheWrite = u?.input_tokens_details?.cache_write_tokens ?? 0;
  return {
    model: res.model,
    inputTokens: Math.max(0, (u?.input_tokens ?? 0) - cacheRead - cacheWrite),
    cacheReadTokens: cacheRead,
    cacheWriteTokens: cacheWrite,
    outputTokens: u?.output_tokens ?? 0,
  };
}

function classify(err: unknown): LlmErrorCode | null {
  if (err instanceof OpenAI.APIConnectionError) return "unavailable";
  if (!(err instanceof OpenAI.APIError)) return null;
  // An empty balance is a 429 with this code, not a separate status.
  if (err.code === "insufficient_quota") return "no_credit";
  if (err.code === "model_not_found") return "bad_model";
  switch (err.status) {
    case 401:
    case 403:
      return "auth";
    case 404:
      return "bad_model";
    case 429:
      return "rate_limited";
    default:
      return "unavailable";
  }
}

export class OpenAIAdapter implements LlmAdapter {
  readonly provider = "openai";
  readonly model: string;
  readonly #client: OpenAI;

  constructor(client: OpenAI, model = OPENAI_DEFAULT_MODEL) {
    this.#client = client;
    this.model = model;
  }

  async completeJson(req: JsonCompletionRequest): Promise<LlmCompletion> {
    const res = await withLlmErrors(this.provider, classify, () =>
      this.#client.responses.create({
        model: this.model,
        instructions: req.system,
        input: [{ role: "user", content: req.parts.map(toInputContent) }],
        text: {
          format: {
            type: "json_schema",
            name: req.schemaName,
            schema: req.jsonSchema,
            strict: true,
          },
        },
      }),
    );

    const usage = toUsage(res);
    if (res.status === "incomplete") {
      const reason = res.incomplete_details?.reason ?? "unknown";
      throw new LlmError(this.provider, "bad_output", `incomplete: ${reason}`, { usage });
    }
    const refused = res.output.some(
      (item) => item.type === "message" && item.content.some((c) => c.type === "refusal"),
    );
    if (refused) throw new LlmError(this.provider, "refused", "declined", { usage });
    if (!res.output_text) {
      throw new LlmError(this.provider, "bad_output", "empty response", { usage });
    }
    return { text: res.output_text, usage };
  }

  async probe(): Promise<LlmUsage> {
    const res = await withLlmErrors(this.provider, classify, () =>
      this.#client.responses.create({ model: this.model, input: "ping", max_output_tokens: 16 }),
    );
    return toUsage(res);
  }
}
