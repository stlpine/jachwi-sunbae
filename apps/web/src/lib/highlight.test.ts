import { describe, expect, it } from "vitest";
import { canShowSource, highlightBox } from "./highlight.ts";

describe("highlightBox", () => {
  it("turns pixels into padded percentages", () => {
    expect(highlightBox([100, 200, 900, 240], { width: 1000, height: 2000 }, 0)).toEqual({
      left: "10%",
      top: "10%",
      width: "80%",
      height: "2%",
    });
    expect(highlightBox([100, 200, 900, 240], { width: 1000, height: 2000 }, 10).left).toBe("9%");
  });

  it("stays inside the photo", () => {
    const box = highlightBox([0, 0, 1000, 50], { width: 1000, height: 1000 }, 20);
    expect(box.left).toBe("0%");
    expect(box.width).toBe("100%");
  });
});

describe("canShowSource", () => {
  const item = { bbox: [1, 2, 3, 4] as [number, number, number, number], page: 2 };
  it("needs a real box, its page, and that page on this device", () => {
    expect(canShowSource(item, false, 2)).toBe(true);
    expect(canShowSource(item, true, 2)).toBe(false); // sample boxes aren't the user's photo
    expect(canShowSource(item, false, 1)).toBe(false);
    expect(canShowSource({ bbox: null, page: 2 }, false, 2)).toBe(false);
  });
});
