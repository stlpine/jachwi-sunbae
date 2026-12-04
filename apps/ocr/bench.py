"""Times OCR per page on this machine: python bench.py [--threads N] IMAGE...

Run it in the ocr image so it measures what the server does (gVisor included):
  docker compose -f deploy/compose.yaml run --rm -v "$PWD/bench:/bench:ro" ocr \\
    python bench.py /bench/*.jpg
"""

import argparse
import time

import cv2

from server import create_engine

parser = argparse.ArgumentParser()
parser.add_argument("--threads", type=int, default=None, help="default: ONNX Runtime decides")
parser.add_argument("images", nargs="+")
args = parser.parse_args()

engine = create_engine(args.threads)
pages = [(path, cv2.imread(path)) for path in args.images]
if any(img is None for _, img in pages):
    raise SystemExit("could not read one of the images")
engine(pages[0][1])  # warm-up: the first call loads the models

total = 0.0
for path, img in pages:
    start = time.perf_counter()
    result = engine(img)
    took = time.perf_counter() - start
    total += took
    print(f"{path}: {took:.1f}s, {len(result.txts or [])} lines", flush=True)
label = f"{args.threads} threads" if args.threads else "default threads"
print(f"{label}, {len(pages)} pages: {total:.1f}s", flush=True)
