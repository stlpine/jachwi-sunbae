import { normalize } from "./text.ts";

// Is this a lease at all? (SPEC 8.3 계약서인지 확인) Every lease form prints most of
// these words; a street sign, a menu, or a book page has almost none. Synonyms share a
// group so "차임" and "월세" count once.
const LEASE_WORDS: readonly string[][] = [
  ["임대인"],
  ["임차인"],
  ["보증금"],
  ["차임", "월세"],
  ["임대차"],
  ["계약금"],
  ["잔금"],
  ["특약"],
  ["전세"],
  ["관리비"],
];
export const MIN_LEASE_WORDS = 3;

export function leaseWordCount(text: string): number {
  const n = normalize(text);
  return LEASE_WORDS.filter((group) => group.some((w) => n.includes(w))).length;
}

export function looksLikeLease(text: string): boolean {
  return leaseWordCount(text) >= MIN_LEASE_WORDS;
}
