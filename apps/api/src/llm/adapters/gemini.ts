import {
  ApiError,
  type GenerateContentResponse,
  type GoogleGenAI,
  type Part,
  ThinkingLevel,
} from "@google/genai";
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

export const GEMINI_DEFAULT_MODEL = "gemini-3.8-flash";

function toPart(part: LlmPart): Part {
  if (part.type === "text") return { text: part.text };
  return { inlineData: { mimeType: part.mediaType, data: part.base64 } };
}

// Gemini returns 429 for both per-minute limits and a used-up quota, with no
// separate code, so an empty balance shows up as "rate_limited" here.
function classify(err: unknown): LlmErrorCode | null {
  if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
    return "unavailable";
  }
  if (!(err instanceof ApiError)) return null;
  switch (err.status) {
    case 400:
      return /API_KEY_INVALID|API key not valid/i.test(err.message) ? "auth" : "unavailable";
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

export class GeminiAdapter implements LlmAdapter {
  readonly provider = "gemini";
  readonly model: string;
  readonly #client: GoogleGenAI;

  constructor(client: GoogleGenAI, model = GEMINI_DEFAULT_MODEL) {
    this.#client = client;
    this.model = model;
  }

  async completeJson(req: JsonCompletionRequest): Promise<LlmCompletion> {
    const res = await withLlmErrors(this.provider, classify, () =>
      this.#client.models.generateContent({
        model: this.model,
        contents: [{ role: "user", parts: req.parts.map(toPart) }],
        config: {
          systemInstruction: req.system,
          responseMimeType: "application/json",
          responseJsonSchema: req.jsonSchema,
          // The default level thought for 100 s and ~17k tokens on one checklist call;
          // reading and rewording a contract doesn't need it.
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      }),
    );

    const usage = this.#toUsage(res);
    const blocked = res.promptFeedback?.blockReason;
    if (blocked) throw new LlmError(this.provider, "refused", `blocked: ${blocked}`, { usage });
    const finish = res.candidates?.[0]?.finishReason;
    if (finish && finish !== "STOP") {
      throw new LlmError(this.provider, "bad_output", `stopped early: ${finish}`, { usage });
    }
    if (!res.text) throw new LlmError(this.provider, "bad_output", "empty response", { usage });
    return { text: res.text, usage };
  }

  // promptTokenCount includes cached tokens; thinking tokens are billed as output
  // but reported apart from candidatesTokenCount.
  #toUsage(res: GenerateContentResponse): LlmUsage {
    const u = res.usageMetadata;
    const cacheRead = u?.cachedContentTokenCount ?? 0;
    return {
      model: res.modelVersion ?? this.model,
      inputTokens: Math.max(0, (u?.promptTokenCount ?? 0) - cacheRead),
      cacheReadTokens: cacheRead,
      cacheWriteTokens: 0,
      outputTokens: (u?.candidatesTokenCount ?? 0) + (u?.thoughtsTokenCount ?? 0),
    };
  }

  async probe(): Promise<LlmUsage> {
    const res = await withLlmErrors(this.provider, classify, () =>
      this.#client.models.generateContent({
        model: this.model,
        contents: "ping",
        config: { maxOutputTokens: 16 },
      }),
    );
    return this.#toUsage(res);
  }
}
