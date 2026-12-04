// What an uploaded file really is, from its first bytes rather than the type the
// client declared, and how big it would be once decoded. Reading the size from the
// header lets us refuse decompression bombs (a small file that decodes to gigabytes)
// before OpenCV or a browser ever decodes them.

export type ImageType = "image/jpeg" | "image/png" | "image/webp";
export type ImageInfo = { type: ImageType; width: number; height: number };

// 50 megapixels: room for a 48 MP phone photo, far below what exhausts memory.
export const MAX_PIXELS = 50_000_000;

const u16be = (b: Uint8Array, i: number) => ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0);
const u16le = (b: Uint8Array, i: number) => (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8);
const u24le = (b: Uint8Array, i: number) => u16le(b, i) | ((b[i + 2] ?? 0) << 16);
const u32be = (b: Uint8Array, i: number) => u16be(b, i) * 65536 + u16be(b, i + 2);
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));

function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  let i = 2; // after FF D8
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1] ?? 0;
    if (marker === 0xff) {
      i += 1; // fill byte
      continue;
    }
    // Markers without a length field.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      i += 2;
      continue;
    }
    // SOF0-SOF15 carry the frame size; C4 (DHT), C8 (JPG) and CC (DAC) don't.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: u16be(b, i + 5), width: u16be(b, i + 7) };
    }
    const length = u16be(b, i + 2);
    if (length < 2) return null;
    i += 2 + length;
  }
  return null;
}

function webpSize(b: Uint8Array): { width: number; height: number } | null {
  const chunk = ascii(b, 12, 4);
  if (chunk === "VP8 " && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) {
    return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
  }
  if (chunk === "VP8L" && b[20] === 0x2f) {
    const bits = u16le(b, 21) | (u16le(b, 23) * 65536);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") return { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
  return null;
}

export function inspectImage(b: Uint8Array): ImageInfo | null {
  let type: ImageType | null = null;
  let size: { width: number; height: number } | null = null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    type = "image/jpeg";
    size = jpegSize(b);
  } else if (ascii(b, 0, 8) === "\x89PNG\r\n\x1a\n" && ascii(b, 12, 4) === "IHDR") {
    type = "image/png";
    size = { width: u32be(b, 16), height: u32be(b, 20) };
  } else if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") {
    type = "image/webp";
    size = webpSize(b);
  }
  if (!type || !size || size.width < 1 || size.height < 1) return null;
  return { type, ...size };
}

export type UploadCheck =
  | { ok: true; info: ImageInfo }
  | { ok: false; error: "unsupported_type" | "too_large" };

export function checkUpload(bytes: Uint8Array): UploadCheck {
  const info = inspectImage(bytes);
  if (!info) return { ok: false, error: "unsupported_type" };
  if (info.width * info.height > MAX_PIXELS) return { ok: false, error: "too_large" };
  return { ok: true, info };
}
