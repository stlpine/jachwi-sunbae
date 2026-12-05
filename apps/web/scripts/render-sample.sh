#!/bin/sh
# Renders public/sample/contract.pdf into the page images the sample button uploads.
# Fixed files, so every phone sends the same bytes and the server's sample cache hits.
# Rerun after replacing contract.pdf. Needs Docker only.
set -eu
dir="$(cd "$(dirname "$0")/.." && pwd)/public/sample"
rm -f "$dir"/page-*.jpg
docker run --rm -v "$dir:/sample" python:3.12-slim sh -c '
pip install -q --root-user-action=ignore pymupdf==1.26.5 && python - <<PY
import json, pymupdf
doc = pymupdf.open("/sample/contract.pdf")
names = []
for i, page in enumerate(doc, 1):
    scale = 2000 / max(page.rect.width, page.rect.height)  # the app'"'"'s long edge
    pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
    name = f"page-{i}.jpg"
    pix.save(f"/sample/{name}", jpg_quality=85)
    names.append(name)
json.dump({"pages": names}, open("/sample/pages.json", "w"))
print(names)
PY'
