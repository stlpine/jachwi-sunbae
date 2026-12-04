import { describe, expect, it } from "vitest";
import { jpegHeader, pngHeader, webpHeader } from "../fixtures/images.ts";
import { checkUpload, inspectImage, MAX_PIXELS } from "./image-check.ts";

const bytes = (...parts: (number[] | string)[]) =>
  Uint8Array.from(
    parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)),
  );
const le16 = (n: number) => [n & 0xff, n >> 8];
const jpeg = jpegHeader;
const png = pngHeader;
const webpVp8x = webpHeader;
const webpVp8 = (w: number, h: number) =>
  bytes(
    "RIFF",
    [0, 0, 0, 0],
    "WEBP",
    "VP8 ",
    [0, 0, 0, 0],
    [0, 0, 0],
    [0x9d, 0x01, 0x2a],
    le16(w),
    le16(h),
  );

describe("inspectImage", () => {
  it("reads type and size from the header", () => {
    expect(inspectImage(jpeg(4000, 3000))).toEqual({
      type: "image/jpeg",
      width: 4000,
      height: 3000,
    });
    expect(inspectImage(png(800, 1130))).toEqual({ type: "image/png", width: 800, height: 1130 });
    expect(inspectImage(webpVp8x(1600, 1200))).toEqual({
      type: "image/webp",
      width: 1600,
      height: 1200,
    });
    expect(inspectImage(webpVp8(640, 480))).toEqual({
      type: "image/webp",
      width: 640,
      height: 480,
    });
  });

  it("ignores what the file claims to be", () => {
    expect(inspectImage(bytes("<html><script>alert(1)</script></html>"))).toBeNull();
    expect(inspectImage(bytes("%PDF-1.7\n"))).toBeNull();
    expect(inspectImage(bytes([0xff, 0xd8, 0xff]))).toBeNull(); // JPEG start, no frame
  });
});

describe("checkUpload", () => {
  it("accepts normal photos", () => {
    expect(checkUpload(jpeg(8000, 6000))).toMatchObject({ ok: true }); // 48 MP phone photo
  });

  it("refuses decompression bombs before decoding", () => {
    expect(checkUpload(png(50_000, 50_000))).toEqual({ ok: false, error: "too_large" });
    expect(checkUpload(jpeg(65_000, 65_000))).toEqual({ ok: false, error: "too_large" });
    expect(50_000 * 50_000).toBeGreaterThan(MAX_PIXELS);
  });

  it("refuses non-images", () => {
    expect(checkUpload(bytes("GIF89a"))).toEqual({ ok: false, error: "unsupported_type" });
  });
});
