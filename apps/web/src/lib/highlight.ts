import type { AnalysisItem } from "@jachwi/shared";

// Where to draw a source sentence's box over its page photo, as percentages of the
// photo, so it stays right at any displayed size. Padded a little and kept inside.
export function highlightBox(
  bbox: [number, number, number, number],
  size: { width: number; height: number },
  pad = 6,
) {
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
  const x0 = clamp(bbox[0] - pad, size.width);
  const y0 = clamp(bbox[1] - pad, size.height);
  const x1 = clamp(bbox[2] + pad, size.width);
  const y1 = clamp(bbox[3] + pad, size.height);
  return {
    left: `${(x0 / size.width) * 100}%`,
    top: `${(y0 / size.height) * 100}%`,
    width: `${((x1 - x0) / size.width) * 100}%`,
    height: `${((y1 - y0) / size.height) * 100}%`,
  };
}

// A sentence can be shown on its photo only with a real box, its page, and that page here.
export const canShowSource = (
  item: Pick<AnalysisItem, "bbox" | "page">,
  sample: boolean,
  pageCount: number,
) => !sample && !!item.bbox && !!item.page && item.page <= pageCount;
