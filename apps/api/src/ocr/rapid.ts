import { z } from "zod";
import type { OcrLine } from "../rules/ocr.ts";
import type { OcrEngine, PageImage, Redactor } from "./engine.ts";
import type { MaskRegion } from "./pii.ts";

// Clients for the RapidOCR sidecar in apps/ocr. It is reachable only inside Compose.

const BBox = z.tuple([z.number(), z.number(), z.number(), z.number()]);
const OcrResponse = z.object({
  lines: z.array(z.object({ text: z.string(), page: z.number().int().positive(), bbox: BBox })),
});
const RedactResponse = z.object({
  pages: z.array(z.object({ mediaType: z.literal("image/jpeg"), base64: z.string().min(1) })),
});

// Recognition takes seconds per page on the ARM server; ten pages need headroom.
const OCR_TIMEOUT_MS = 180_000;
const REDACT_TIMEOUT_MS = 60_000;

async function post(url: string, body: unknown, timeoutMs: number): Promise<unknown> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`OCR service ${new URL(url).pathname}: HTTP ${res.status}`);
  return res.json();
}

export class RapidOcr implements OcrEngine {
  readonly name = "rapidocr";
  readonly #url: string;

  constructor(url: string) {
    this.#url = url.replace(/\/$/, "");
  }

  async recognize(pages: readonly PageImage[]): Promise<OcrLine[]> {
    const body = { pages: pages.map((p) => ({ base64: p.base64 })) };
    return OcrResponse.parse(await post(`${this.#url}/ocr`, body, OCR_TIMEOUT_MS)).lines;
  }
}

export class RapidRedactor implements Redactor {
  readonly redacts = true;
  readonly #url: string;

  constructor(url: string) {
    this.#url = url.replace(/\/$/, "");
  }

  async redact(pages: readonly PageImage[], regions: readonly MaskRegion[]): Promise<PageImage[]> {
    const body = {
      pages: pages.map((p, i) => ({
        base64: p.base64,
        regions: regions.filter((r) => r.page === i + 1).map((r) => r.bbox),
      })),
    };
    const { pages: masked } = RedactResponse.parse(
      await post(`${this.#url}/redact`, body, REDACT_TIMEOUT_MS),
    );
    if (masked.length !== pages.length)
      throw new Error("OCR service returned a different page count");
    return masked;
  }
}
