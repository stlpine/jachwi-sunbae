"""OCR and masking for the API (SPEC 8.2). Internal only: Compose publishes no port."""

import base64
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import cv2
import numpy as np
from rapidocr import LangRec, ModelType, OCRVersion, RapidOCR

# Ten pages of 10 MB each, base64-encoded, plus JSON.
MAX_BODY = 150 * 1024 * 1024


def create_engine(threads: int | None = None) -> RapidOCR:
    # The default recognizer is Chinese/English and cannot read Hangul. The 180-degree
    # line classifier flipped upright lines on real contract photos and turned them into
    # junk; pages arrive upright (the browser applies EXIF rotation), so it stays off.
    return RapidOCR(
        params={
            "Global.use_cls": False,
            "Rec.lang_type": LangRec.KOREAN,
            "Rec.ocr_version": OCRVersion.PPOCRV5,
            "Rec.model_type": ModelType.MOBILE,
            # ONNX Runtime's own choice oversubscribed cores in tests; OCR_THREADS pins it.
            "EngineConfig.onnxruntime.intra_op_num_threads": threads or -1,
        }
    )


def decode(b64: str) -> np.ndarray:
    try:
        img = cv2.imdecode(np.frombuffer(base64.b64decode(b64), np.uint8), cv2.IMREAD_COLOR)
    except cv2.error as err:
        # Raised, not returned, for images past OPENCV_IO_MAX_IMAGE_PIXELS (Dockerfile).
        raise ValueError("image too large or unreadable") from err
    if img is None:
        raise ValueError("not an image")
    return img


def recognize(engine: RapidOCR, pages: list[dict]) -> list[dict]:
    """Lines with 1-based page numbers and [x0, y0, x1, y1] boxes in image pixels."""
    lines = []
    for number, page in enumerate(pages, start=1):
        result = engine(decode(page["base64"]))
        if result.txts is None:
            continue
        for text, box, score in zip(result.txts, result.boxes, result.scores):
            xs = [float(p[0]) for p in box]
            ys = [float(p[1]) for p in box]
            lines.append(
                {
                    "text": text,
                    "page": number,
                    "bbox": [min(xs), min(ys), max(xs), max(ys)],
                    "score": float(score),
                }
            )
    return lines


def redact(pages: list[dict]) -> list[dict]:
    """Paints each region black. Regions may run past the image; they are clipped."""
    out = []
    for page in pages:
        img = decode(page["base64"])
        h, w = img.shape[:2]
        for x0, y0, x1, y1 in page["regions"]:
            a = (max(0, int(x0)), max(0, int(y0)))
            b = (min(w - 1, int(np.ceil(x1))), min(h - 1, int(np.ceil(y1))))
            if a[0] <= b[0] and a[1] <= b[1]:
                cv2.rectangle(img, a, b, (0, 0, 0), thickness=-1)
        ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 90])
        if not ok:
            raise ValueError("could not encode the page")
        out.append({"mediaType": "image/jpeg", "base64": base64.b64encode(buf).decode()})
    return out


def make_handler(engine: RapidOCR):
    # One recognition at a time: ONNX Runtime already uses every core per call.
    lock = threading.Lock()

    class Handler(BaseHTTPRequestHandler):
        def _send(self, status: int, body: dict) -> None:
            data = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self) -> None:
            if self.path == "/health":
                self._send(200, {"ok": True})
            else:
                self._send(404, {"error": "not_found"})

        def do_POST(self) -> None:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > MAX_BODY:
                self._send(413, {"error": "bad_size"})
                return
            try:
                pages = json.loads(self.rfile.read(length))["pages"]
                if self.path == "/ocr":
                    with lock:
                        self._send(200, {"lines": recognize(engine, pages)})
                elif self.path == "/redact":
                    self._send(200, {"pages": redact(pages)})
                else:
                    self._send(404, {"error": "not_found"})
            except (ValueError, KeyError, TypeError) as err:
                self._send(400, {"error": "bad_request", "detail": str(err)})

        def log_message(self, format: str, *args) -> None:
            # Request lines only; never log bodies, which hold contract images.
            print(f"{self.address_string()} {format % args}", flush=True)

    return Handler


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    threads = int(os.environ.get("OCR_THREADS") or 0) or None
    server = ThreadingHTTPServer(("0.0.0.0", port), make_handler(create_engine(threads)))
    print(f"ocr listening on {port}", flush=True)
    server.serve_forever()
