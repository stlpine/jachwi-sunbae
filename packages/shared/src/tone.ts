import type { ChecklistItem } from "./checklist.ts";
import { PLAIN_WORDS } from "./plain-words.ts";

// Rule-based tone checker (SPEC 5.1, 8.2 톤 검수). It finds the writing-rule
// violations code can see; an item with any issue goes back to the LLM to be
// rewritten. Rules that need judgment (numbers in my situation, active voice) are
// left to the prompt.

export type ToneRule =
  | "not_haeyo" // rule 1: 합니다체, 한다체, or noun endings like "함", "임"
  | "unexplained_term" // rule 2: legal term without the plain word first
  | "long_sentence" // rule 3: one piece of information per sentence
  | "scare" // rule 5: alarming words instead of a reason and a next step
  | "legal_verdict" // rule 6: "불법입니다" and other flat legal conclusions
  | "legal_judgment" // rule 6: any legality call, even hedged, in LLM-written text
  | "no_next_action" // rule 7: the item's task must end in something to do
  | "blames_user" // rule 8: "확인했어야 합니다"
  | "stiff_phrase"; // rule 9: officialese such as "불이익", "바랍니다"

export type ToneIssue = { rule: ToneRule; sentence: string; detail?: string };

// Characters per sentence, spaces excluded. The longest sentence in the SPEC's
// approved copy is 36; past 40 a sentence usually carries two points.
export const MAX_SENTENCE_LENGTH = 40;

const QUOTED = /"[^"]*"|“[^”]*”|「[^」]*」|'[^']*'/g;
// 해요체 endings, including 지요 -> 죠 and questions ending in 까요.
const HAEYO_END = /(요|죠)[.?!…~]*$/;
const NEXT_ACTION_END = /(세요|봐요|까요)[.?!…]*$/;
const VERDICT = /불법|위법|무효|효력이없|법위반/;
const HEDGE = /수있|수도있/;
// Only rule code may say a clause conflicts with the law (SPEC 5.1 rule 6).
const LEGALITY = /법에맞지않|법과맞지않|법에어긋|법과다를|법을어기|효력이없|무효|불법|위법|법위반/;
const SCARE = /⚠|위험한조항|절대|큰일|!!/;
const BLAME = /했어야|하셨어야|않았어야|안했어야/;
const STIFF = /불이익|바랍니다|요망|하시기바/;

// Splits on sentence-final punctuation and newlines, but never inside quotes, so a
// question the user should ask stays one sentence.
export function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  let current = "";
  let quote: string | null = null;
  const closer: Record<string, string> = { '"': '"', "“": "”", "「": "」" };
  const chars = [...text];
  chars.forEach((ch, i) => {
    current += ch;
    const decimal = ch === "." && /\d/.test(chars[i - 1] ?? "") && /\d/.test(chars[i + 1] ?? "");
    if (quote) {
      if (ch === closer[quote]) quote = null;
    } else if (ch in closer) quote = ch;
    else if (ch === "\n" || (".?!".includes(ch) && !decimal)) {
      if (current.trim()) sentences.push(current.trim());
      current = "";
    }
  });
  if (current.trim()) sentences.push(current.trim());
  // "물어보세요." followed by '"…"' on its own: attach the quote to the sentence before.
  return sentences.reduce<string[]>((out, s) => {
    if (/^["“「]/.test(s) && out.length) out[out.length - 1] += ` ${s}`;
    else out.push(s);
    return out;
  }, []);
}

const compact = (s: string) => s.replace(/\s+/g, "");
// The sentence without quoted speech, which follows the speaker's register, not ours.
const ownWords = (s: string) =>
  s
    .replace(QUOTED, "")
    .replace(/[:：]\s*$/, "")
    .trim();

function insideParentheses(sentence: string, index: number): boolean {
  const before = sentence.slice(0, index);
  return before.lastIndexOf("(") > before.lastIndexOf(")");
}

function unexplainedTerms(sentence: string): string[] {
  const found: string[] = [];
  for (const { term, strict, aliases = [], pattern: own } of PLAIN_WORDS) {
    if (!strict) continue;
    for (const word of [term, ...aliases]) {
      const source = word === term && own ? own : word.replace(/\s+/g, "\\s*");
      const pattern = new RegExp(source, "g");
      const bare = [...sentence.matchAll(pattern)].some(
        (m) => !insideParentheses(sentence, m.index ?? 0),
      );
      if (bare) found.push(word);
    }
  }
  return found;
}

export function checkTone(
  text: string,
  { requireAction = false, generated = false } = {},
): ToneIssue[] {
  const issues: ToneIssue[] = [];
  const sentences = splitSentences(text);
  for (const sentence of sentences) {
    const own = ownWords(sentence);
    const flat = compact(own);
    if (!flat) continue;
    if (!HAEYO_END.test(flat)) issues.push({ rule: "not_haeyo", sentence });
    for (const term of unexplainedTerms(own)) {
      issues.push({ rule: "unexplained_term", sentence, detail: term });
    }
    if (flat.length > MAX_SENTENCE_LENGTH) {
      issues.push({ rule: "long_sentence", sentence, detail: `${flat.length}자` });
    }
    if (SCARE.test(flat)) issues.push({ rule: "scare", sentence });
    if (VERDICT.test(flat) && !HEDGE.test(flat)) issues.push({ rule: "legal_verdict", sentence });
    else if (generated && LEGALITY.test(flat)) issues.push({ rule: "legal_judgment", sentence });
    if (BLAME.test(flat)) issues.push({ rule: "blames_user", sentence });
    if (STIFF.test(flat)) issues.push({ rule: "stiff_phrase", sentence });
  }
  const last = sentences.at(-1);
  if (requireAction && last && !NEXT_ACTION_END.test(compact(ownWords(last)))) {
    issues.push({ rule: "no_next_action", sentence: last });
  }
  return issues;
}

// The task must end in something to do; the reason only has to read well. The source
// clause is the contract's own wording and is not checked. `generated` marks text the
// LLM wrote.
export function checkItemTone(
  item: Pick<ChecklistItem, "task" | "why">,
  { generated = false } = {},
): ToneIssue[] {
  return [
    ...checkTone(item.task, { requireAction: true, generated }),
    ...checkTone(item.why, { generated }),
  ];
}
