import { createHash } from "node:crypto";
import type { Analysis } from "@jachwi/shared";
import type { PageImage } from "../ocr/engine.ts";

// Results for the sample contract (SPEC 6), so a class tapping the sample button costs
// one analysis. Keyed by the exact page bytes and the model. In memory only: a restart
// or deploy empties it, so a changed prompt never serves an old result.
export class SampleCache {
  readonly #entries = new Map<string, Promise<Analysis>>();
  readonly #max: number;

  constructor(max = 10) {
    this.#max = max;
  }

  static key(pages: readonly PageImage[], model: string): string {
    const hash = createHash("sha256").update(model);
    for (const page of pages) hash.update(page.mediaType).update(page.base64);
    return hash.digest("hex");
  }

  // Requests that arrive while the first is still running wait for its result.
  get(key: string, run: () => Promise<Analysis>): Promise<Analysis> {
    const known = this.#entries.get(key);
    if (known) return known;
    const pending = run();
    this.#entries.set(key, pending);
    pending.catch(() => this.#entries.delete(key));
    if (this.#entries.size > this.#max) {
      const oldest = this.#entries.keys().next().value;
      if (oldest !== undefined) this.#entries.delete(oldest);
    }
    return pending;
  }
}
