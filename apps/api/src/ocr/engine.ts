import { buildContract, DEMO_CONTRACT } from "../fixtures/sample-contract.ts";
import type { OcrLine } from "../rules/ocr.ts";
import type { PiiHit } from "./pii.ts";

export type PageImage = { mediaType: "image/jpeg" | "image/png" | "image/webp"; base64: string };

// Reads printed text and where it sits on each page. RapidOCR will implement this.
export interface OcrEngine {
  readonly name: string;
  recognize(pages: readonly PageImage[]): Promise<OcrLine[]>;
}

// Paints over personal data on the page images before the LLM sees them.
export interface Redactor {
  // False for stand-ins that return pages untouched. The pipeline refuses to pair
  // one of those with a real LLM, so unmasked contracts never leave the server.
  readonly redacts: boolean;
  redact(pages: readonly PageImage[], hits: readonly PiiHit[]): Promise<PageImage[]>;
}

// Ignores the images and returns the sample contract's lines. Development only.
export class FakeOcr implements OcrEngine {
  readonly name = "fake";
  readonly #lines: OcrLine[];

  constructor(lines: OcrLine[] = buildContract(DEMO_CONTRACT).lines) {
    this.#lines = lines;
  }

  async recognize(): Promise<OcrLine[]> {
    return this.#lines;
  }
}

export class NoopRedactor implements Redactor {
  readonly redacts = false;
  async redact(pages: readonly PageImage[]): Promise<PageImage[]> {
    return [...pages];
  }
}
