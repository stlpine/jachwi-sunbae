import base64
import unittest

import cv2
import numpy as np

from server import create_engine, recognize, redact


def page(img: np.ndarray) -> str:
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return base64.b64encode(buf).decode()


def decode(b64: str) -> np.ndarray:
    return cv2.imdecode(np.frombuffer(base64.b64decode(b64), np.uint8), cv2.IMREAD_COLOR)


class RedactTest(unittest.TestCase):
    def test_paints_region_and_clips(self):
        img = np.full((100, 200, 3), 255, np.uint8)
        [out] = redact([{"base64": page(img), "regions": [[50, 20, 1e6, 40]]}])
        masked = decode(out["base64"])
        self.assertEqual(out["mediaType"], "image/jpeg")
        self.assertLess(masked[30, 120].mean(), 20)
        self.assertGreater(masked[70, 120].mean(), 235)

    def test_rejects_non_images(self):
        with self.assertRaises(ValueError):
            redact([{"base64": base64.b64encode(b"nope").decode(), "regions": []}])


class RecognizeTest(unittest.TestCase):
    def test_reads_a_phone_number_with_its_box(self):
        img = np.full((120, 700, 3), 255, np.uint8)
        cv2.putText(img, "010-1234-5678", (40, 80), cv2.FONT_HERSHEY_SIMPLEX, 1.6, (0, 0, 0), 3)
        lines = recognize(create_engine(), [{"base64": page(img)}])
        self.assertTrue(any("1234" in line["text"] for line in lines), lines)
        x0, y0, x1, y1 = lines[0]["bbox"]
        self.assertEqual(lines[0]["page"], 1)
        self.assertTrue(x0 < 100 and y0 < 60 and x1 > 300 and y1 > 70, lines[0]["bbox"])

    def test_pinned_threads_still_read(self):
        img = np.full((120, 700, 3), 255, np.uint8)
        cv2.putText(img, "2026", (40, 80), cv2.FONT_HERSHEY_SIMPLEX, 1.6, (0, 0, 0), 3)
        self.assertTrue(recognize(create_engine(threads=2), [{"base64": page(img)}]))

    def test_blank_page_has_no_lines(self):
        img = np.full((100, 100, 3), 255, np.uint8)
        self.assertEqual(recognize(create_engine(), [{"base64": page(img)}]), [])


if __name__ == "__main__":
    unittest.main()
