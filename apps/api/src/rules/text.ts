// Text helpers shared by the rule checks. OCR output and the reference text differ in
// spacing, middle dots, checkbox glyphs, and the odd misread character, so every
// comparison goes through normalize() and a fuzzy measure.

// ㆍ (U+318D) must be mapped before NFKC, which turns it into a combining jamo.
const MIDDLE_DOTS = /[‧·ㆍ・•∙\u2024\u119E]/g;
const CHECKBOXES = /[□■☐☑☒✓✔▣◻◼]/g;

// NFKC folds full-width forms; whitespace is dropped because Korean OCR spacing is
// unreliable and the PDFs wrap lines mid-word.
export function normalize(text: string): string {
  return text
    .replace(MIDDLE_DOTS, "·")
    .normalize("NFKC")
    .replace(/[“”„‟]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, "");
}

// For comparing a filled-in contract with the blank standard form: also drops the
// digits, separators, and checkbox marks people write into the blanks.
export function blankInsensitive(text: string): string {
  return normalize(text)
    .replace(CHECKBOXES, "")
    .replace(/[\d,.\\₩_]/g, "");
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row.push(Math.min((prev[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost));
    }
    prev = row;
  }
  return prev[b.length] ?? 0;
}

// 1 for identical strings, 0 for nothing in common.
export function similarity(a: string, b: string): number {
  const longest = Math.max(a.length, b.length);
  return longest === 0 ? 1 : 1 - levenshtein(a, b) / longest;
}

// Cheap pre-filter before the quadratic similarity(): Dice coefficient on bigrams.
export function bigramDice(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const counts = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const g = a.slice(i, i + 2);
    counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  let shared = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const g = b.slice(i, i + 2);
    const n = counts.get(g) ?? 0;
    if (n > 0) {
      shared++;
      counts.set(g, n - 1);
    }
  }
  return (2 * shared) / (a.length - 1 + b.length - 1);
}

export type SubstringMatch = { start: number; end: number; similarity: number };

// Best approximate occurrence of `needle` anywhere in `haystack` (semi-global edit
// distance: skipping text before and after the match is free). O(n·m).
export function findApproximate(haystack: string, needle: string): SubstringMatch {
  const m = needle.length;
  if (m === 0) return { start: 0, end: 0, similarity: 1 };
  // dist[i] and start[i]: cost and start offset of the best alignment of needle[0..i)
  // ending at the current haystack position.
  let dist = Array.from({ length: m + 1 }, (_, i) => i);
  let start = new Array<number>(m + 1).fill(0);
  let best = { cost: m, end: 0, start: 0 };
  for (let j = 1; j <= haystack.length; j++) {
    const nextDist = [0];
    const nextStart = [j];
    for (let i = 1; i <= m; i++) {
      const sub = (dist[i - 1] ?? 0) + (needle[i - 1] === haystack[j - 1] ? 0 : 1);
      const del = (dist[i] ?? 0) + 1; // skip a haystack char inside the match
      const ins = (nextDist[i - 1] ?? 0) + 1; // needle char missing from haystack
      if (sub <= del && sub <= ins) {
        nextDist.push(sub);
        nextStart.push(start[i - 1] ?? 0);
      } else if (del <= ins) {
        nextDist.push(del);
        nextStart.push(start[i] ?? 0);
      } else {
        nextDist.push(ins);
        nextStart.push(nextStart[i - 1] ?? 0);
      }
    }
    dist = nextDist;
    start = nextStart;
    const cost = dist[m] ?? m;
    if (cost < best.cost) best = { cost, end: j, start: start[m] ?? 0 };
  }
  return { start: best.start, end: best.end, similarity: 1 - best.cost / m };
}
