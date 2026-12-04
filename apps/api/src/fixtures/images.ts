// Image headers for tests: enough for the upload check to read type and size. Nothing
// here decodes them (the fake OCR ignores pixels), so no pixel data is needed.

const be16 = (n: number) => [n >> 8, n & 0xff];
const be32 = (n: number) => [n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
const le16 = (n: number) => [n & 0xff, n >> 8];
const le24 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff];
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));

// SOI, an APP0 segment to skip, then SOF0 with the frame size.
export const jpegHeader = (w = 1200, h = 1600) =>
  Buffer.from([
    ...[0xff, 0xd8, 0xff, 0xe0, ...be16(16)],
    ...text("JFIF\0"),
    ...new Array(9).fill(0),
    ...[0xff, 0xc0, ...be16(17), 8, ...be16(h), ...be16(w)],
    ...new Array(12).fill(0),
  ]);

export const pngHeader = (w = 1200, h = 1600) =>
  Buffer.from([
    ...text("\x89PNG\r\n\x1a\n"),
    ...be32(13),
    ...text("IHDR"),
    ...be32(w),
    ...be32(h),
    8,
    2,
    0,
    0,
    0,
  ]);

export const webpHeader = (w = 1200, h = 1600) =>
  Buffer.from([
    ...text("RIFF"),
    ...be32(0),
    ...text("WEBPVP8X"),
    ...le16(10),
    0,
    0,
    0,
    0,
    0,
    0,
    ...le24(w - 1),
    ...le24(h - 1),
  ]);
