import type { JsonCompletionRequest, LlmAdapter, LlmCompletion, LlmUsage } from "../types.ts";

// Answers from a function instead of a provider, for development and tests without an
// API key. Costs nothing and reports zero tokens.
export type FakeResponder = (req: JsonCompletionRequest) => unknown;

const ZERO = { inputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 };

export class FakeAdapter implements LlmAdapter {
  readonly provider = "fake";
  readonly model = "fake";
  readonly #respond: FakeResponder;

  constructor(respond: FakeResponder) {
    this.#respond = respond;
  }

  async completeJson(req: JsonCompletionRequest): Promise<LlmCompletion> {
    return { text: JSON.stringify(this.#respond(req)), usage: { model: "fake", ...ZERO } };
  }

  async probe(): Promise<LlmUsage> {
    return { model: "fake", ...ZERO };
  }
}
