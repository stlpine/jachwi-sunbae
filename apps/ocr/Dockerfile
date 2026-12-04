# RapidOCR with the Korean PP-OCRv5 recognizer. Build context: apps/ocr.
FROM python:3.12-slim
WORKDIR /app
# OpenCV refuses to decode images over 50 MP, matching the api's own check, so a
# decompression bomb that got past it still can't exhaust memory here.
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OPENCV_IO_MAX_IMAGE_PIXELS=50000000

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY server.py test_server.py bench.py ./
# RapidOCR downloads each model on first use, and the recognizer only runs when the
# detector finds text. Warm up on an image with text so the container starts offline.
RUN python -c "import cv2, numpy as np; from server import create_engine; \
img = np.full((80, 300, 3), 255, np.uint8); \
cv2.putText(img, '2026', (20, 60), cv2.FONT_HERSHEY_SIMPLEX, 1.5, (0, 0, 0), 3); \
assert create_engine()(img).txts"

# A uid and gid nothing on the host uses (999 is often the host's docker group).
RUN groupadd --gid 10002 app \
 && useradd --uid 10002 --gid 10002 --no-create-home --shell /usr/sbin/nologin app
USER app
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"
CMD ["python", "server.py"]
