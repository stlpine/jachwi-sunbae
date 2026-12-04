// Turns picked files into page images for upload. Photos are shrunk and re-encoded,
// PDFs are rendered page by page (SPEC 7.1), so every upload is a JPEG of a sane size.

export const MAX_PAGES = 10;
const LONG_EDGE = 2000; // pixels; enough for small print, well under API limits
const JPEG_QUALITY = 0.85;

export type Page = { id: string; blob: Blob; url: string };

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("encode failed"))),
      "image/jpeg",
      JPEG_QUALITY,
    );
  });
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  return { canvas, ctx };
}

async function imagePage(file: File, longEdge = LONG_EDGE): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, longEdge / Math.max(bitmap.width, bitmap.height));
  const { canvas, ctx } = canvasOf(bitmap.width * scale, bitmap.height * scale);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return toJpeg(canvas);
}

async function pdfPages(file: File): Promise<Blob[]> {
  // Loaded only when someone picks a PDF; pdf.js is large.
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const pdf = await task.promise;
  const blobs: Blob[] = [];
  for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) {
    const page = await pdf.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: LONG_EDGE / Math.max(base.width, base.height) });
    const { canvas, ctx } = canvasOf(viewport.width, viewport.height);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    blobs.push(await toJpeg(canvas));
  }
  await task.destroy();
  return blobs;
}

export async function filesToPages(files: readonly File[]): Promise<Page[]> {
  const blobs: Blob[] = [];
  for (const file of files) {
    if (file.type === "application/pdf") blobs.push(...(await pdfPages(file)));
    else blobs.push(await imagePage(file));
  }
  return blobs.map((blob) => ({ id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob) }));
}

// Room check photos: re-encoding drops EXIF (location included) before upload.
export const shrinkPhoto = (file: File): Promise<Blob> => imagePage(file, 1600);
