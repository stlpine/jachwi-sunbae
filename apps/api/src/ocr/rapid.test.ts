import { afterEach, describe, expect, it, vi } from "vitest";
import { RapidOcr, RapidRedactor } from "./rapid.ts";

const PAGES = [
  { mediaType: "image/jpeg" as const, base64: "P1" },
  { mediaType: "image/png" as const, base64: "P2" },
];

function stubFetch(response: unknown, status = 200) {
  const calls: { url: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify(response), { status });
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("RapidOcr", () => {
  it("returns the service's lines", async () => {
    const line = { text: "보증금", page: 1, bbox: [1, 2, 3, 4], score: 0.99 };
    const calls = stubFetch({ lines: [line] });
    const lines = await new RapidOcr("http://ocr:8000/").recognize(PAGES);
    expect(lines).toEqual([{ text: "보증금", page: 1, bbox: [1, 2, 3, 4] }]);
    expect(calls[0]).toEqual({
      url: "http://ocr:8000/ocr",
      body: { pages: [{ base64: "P1" }, { base64: "P2" }] },
    });
  });

  it("fails on an error status", async () => {
    stubFetch({ error: "bad_request" }, 400);
    await expect(new RapidOcr("http://ocr:8000").recognize(PAGES)).rejects.toThrow(/HTTP 400/);
  });
});

describe("RapidRedactor", () => {
  it("sends each page its own regions", async () => {
    const masked = { mediaType: "image/jpeg", base64: "M" };
    const calls = stubFetch({ pages: [masked, masked] });
    const out = await new RapidRedactor("http://ocr:8000").redact(PAGES, [
      { page: 2, bbox: [1, 1, 5, 5] },
      { page: 1, bbox: [0, 0, 9, 9] },
      { page: 2, bbox: [6, 6, 8, 8] },
    ]);
    expect(out).toEqual([masked, masked]);
    expect(calls[0]?.body).toEqual({
      pages: [
        { base64: "P1", regions: [[0, 0, 9, 9]] },
        {
          base64: "P2",
          regions: [
            [1, 1, 5, 5],
            [6, 6, 8, 8],
          ],
        },
      ],
    });
  });

  it("refuses a reply with missing pages", async () => {
    stubFetch({ pages: [{ mediaType: "image/jpeg", base64: "M" }] });
    await expect(new RapidRedactor("http://ocr:8000").redact(PAGES, [])).rejects.toThrow(
      /page count/,
    );
  });
});
