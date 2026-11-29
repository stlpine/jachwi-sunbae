// Regenerates src/reference/statutes/*.json from the 국가법령정보센터 PDFs in reference/.
// Dev-only; needs poppler's pdftotext on PATH (brew install poppler).
//
//   node scripts/parse-statutes.ts [--joins]
//
// --joins prints every line-break decision so a person can review them.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { STANDARD_CONTRACT } from "../src/reference/standard-contract.ts";
import type { Statute, StatuteArticle } from "../src/reference/statutes.ts";

type Source = { pdf: string; prefix: string; name: string; from?: number; to?: number };
const SOURCES: Source[] = [
  { pdf: "civil-lease-2026-03-17.pdf", prefix: "civil", name: "민법", from: 618, to: 654 },
  { pdf: "hlpa-2026-01-02.pdf", prefix: "hlpa", name: "주택임대차보호법" },
  { pdf: "hlpa-decree-2026-07-01.pdf", prefix: "hlpa-decree", name: "주택임대차보호법 시행령" },
];

// Line breaks the vocabulary rule gets wrong, found by reviewing --joins output.
// Key: "<last fragment>|<next fragment>".
const OVERRIDES: Record<string, "join" | "space"> = {
  // 민법
  "유지하게|할": "space",
  "상당하지|아니하게": "space",
  "합의로|계약을": "space",
  // 주택임대차보호법
  "보증금|반환청구소송의": "join", // 제13조 spells it as one word
  "경매|또는": "space",
  "대항력과|제3조의2제2항에": "space",
  "임대차등기를|신청하는": "space",
  "심의하기|위하여": "space",
  "정지하여야|한다.": "space",
  "대상물|및": "space",
  "따라야|한다.": "space",
  "협의|하여": "join",
  // 주택임대차보호법 시행령
  "법|인”이란": "join",
  "수수료와|정보제공에": "space",
  "전문위원을|둘": "space",
  "따른|한국부동산원(이하": "space",
  "“조정위원”이라|한다)을": "space",
  "또는|이해관계인에게": "space",
  "여비|및": "space",
  "정하여|고시하는": "space",
  "소를|제기하거나": "space",
};

const showJoins = process.argv.includes("--joins");
const ARTICLE = /^제(\d+)조(?:의(\d+))?(?:\(([^)]*)\))?\s*(.*)$/;
const SECTION = /^제\d+(편|장|절)\s/;
const CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";
const ITEM = /^\d+(-\d+)?\.\s/;
const SUB_ITEM = /^[가나다라마바사아자차카타파하]\.\s/;
// Characters that start endings and particles far more often than words.
const SUFFIX_START = /^[은는이가을를의에와과로으할한하된되다야여서며고게지기도만]/;

const clean = (t: string) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
const ymd = (y: string, m: string, d: string) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;

function bodyLines({ pdf, name }: Source): { header: string; lines: string[] } {
  const raw = execFileSync("pdftotext", [`reference/${pdf}`, "-"], { encoding: "utf8" });
  const all = raw.split("\n").map((l) => l.trim());
  const header = all.find((l) => l.startsWith("[시행"));
  if (!header) throw new Error(`no [시행 ...] header in ${pdf}`);
  const start = all.findIndex((l) => ARTICLE.test(l) || SECTION.test(l));
  const end = all.findIndex((l, i) => i > start && l.startsWith("부칙"));
  const furniture = new Set(["법제처", "국가법령정보센터", name]);
  const lines = all
    .slice(start, end === -1 ? undefined : end)
    .filter((l) => l && !furniture.has(l) && !/^\d+$/.test(l) && !SECTION.test(l));
  return { header, lines };
}

const parsed = SOURCES.map((s) => ({ source: s, ...bodyLines(s) }));

// Words known to be whole: anything in the middle of a line (the first and last
// word of a line may be fragments), plus the fully spaced standard contract text.
const whole = new Set<string>();
for (const { lines } of parsed) {
  for (const l of lines) for (const w of l.split(/\s+/).slice(1, -1)) whole.add(clean(w));
}
const contractTexts = [
  ...STANDARD_CONTRACT.clauses.flatMap((c) => c.paragraphs.map((p) => p.text)),
  ...STANDARD_CONTRACT.notices.map((n) => n.text),
];
for (const t of contractTexts) for (const w of t.split(/\s+/)) whole.add(clean(w));

const decisions: string[] = [];
function joinWrapped(prev: string, next: string): string {
  const a = prev.split(/\s+/).at(-1) ?? "";
  const b = next.split(/\s+/)[0] ?? "";
  const [ca, cb] = [clean(a), clean(b)];
  const override = OVERRIDES[`${a}|${b}`];
  const [midWord, rule]: [boolean, string] = override
    ? [override === "join", "override"]
    : whole.has(clean(a + b))
      ? [true, "known word"]
      : /[,:;”]$/.test(a) || /^[“「]/.test(b)
        ? [false, "punctuation"]
        : (/제$/.test(a) && /^\d/.test(b)) || (/\d$/.test(a) && /^(조|항|호)/.test(b))
          ? [true, "article ref"] // 제\n635조, 635\n조
          : !whole.has(ca)
            ? [true, "fragment"]
            : whole.has(cb)
              ? [false, "two words"]
              : [SUFFIX_START.test(cb), "suffix guess"];
  if (showJoins) decisions.push(`${midWord ? "JOIN " : "SPACE"} ${a}|${b}  (${rule})`);
  return prev + (midWord ? "" : " ") + next;
}

// Amendment history is not part of the rule text: <개정 ...>, <신설 ...>, [전문개정 ...].
const stripHistory = (t: string) =>
  t
    .replace(/<[^<>]*?(개\s*정|신\s*설)[^<>]*>/g, "")
    .replace(/\[[^[\]]*?(개정|신설|이동|삭제)[^[\]]*\]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

function parseArticles({ prefix, from = 0, to = Infinity }: Source, lines: string[]) {
  type Draft = { key: [number, number]; title: string; parts: string[] };
  const drafts: Draft[] = [];
  let inList = false;

  for (const line of lines) {
    const m = line.match(ARTICLE);
    const last = drafts.at(-1);
    if (m) {
      const key: [number, number] = [Number(m[1]), Number(m[2] ?? 0)];
      const rest = m[4] ?? "";
      // Real headings carry a (title) or 삭제 and always move forward; anything else is a
      // wrapped line that happens to start with 제N조.
      const headingShape = m[3] !== undefined || rest === "" || rest.startsWith("삭제");
      const forward =
        !last || key[0] > last.key[0] || (key[0] === last.key[0] && key[1] > last.key[1]);
      if (headingShape && forward) {
        drafts.push({ key, title: m[3] ?? "", parts: rest ? [rest] : [] });
        inList = false;
        continue;
      }
    }
    if (!last) continue;
    const parts = last.parts;
    if (CIRCLED.includes(line[0] ?? "")) {
      parts.push(line);
      inList = false;
    } else if (ITEM.test(line) || (inList && SUB_ITEM.test(line))) {
      parts.push(`${parts.pop() ?? ""}\n${line}`);
      inList = true;
    } else if (parts.length === 0) {
      parts.push(line);
    } else {
      parts.push(joinWrapped(parts.pop() ?? "", line));
    }
  }

  return drafts
    .filter((d) => d.key[0] >= from && d.key[0] <= to && d.title !== "")
    .map((d): StatuteArticle => {
      const [n, sub] = d.key;
      const id = `${prefix}-${n}${sub ? `_${sub}` : ""}`;
      const texts = d.parts.map(stripHistory).filter(Boolean);
      const numbered = texts.length > 0 && texts.every((t) => CIRCLED.includes(t[0] ?? ""));
      return {
        id,
        label: `제${n}조${sub ? `의${sub}` : ""}`,
        title: d.title,
        paragraphs: numbered
          ? texts.map((t, i) => ({ id: `${id}-${i + 1}`, number: i + 1, text: t.slice(1).trim() }))
          : [{ id, number: null, text: texts.join("\n") }],
      };
    });
}

for (const { source, header, lines } of parsed) {
  // [시행 2026. 3. 17.] [법률 제21454호, 2026. 3. 17., 일부개정]
  const h = header.match(
    /^\[시행 (\d{4})\. (\d{1,2})\. (\d{1,2})\.\] \[(.+? 제\d+호), (\d{4})\. (\d{1,2})\. (\d{1,2})\./,
  );
  if (!h) throw new Error(`unexpected header in ${source.pdf}: ${header}`);
  const [, ey = "", em = "", ed = "", number = "", py = "", pm = "", pd = ""] = h;
  if (showJoins) decisions.push(`=== ${source.name}`);
  const statute: Statute = {
    prefix: source.prefix,
    name: source.name,
    number,
    promulgated: ymd(py, pm, pd),
    effective: ymd(ey, em, ed),
    source: `국가법령정보센터 (law.go.kr), reference/${source.pdf}`,
    articles: parseArticles(source, lines),
  };
  const out = `src/reference/statutes/${source.prefix}.json`;
  writeFileSync(out, `${JSON.stringify(statute, null, 2)}\n`);
  console.error(`${source.name}: ${statute.articles.length} articles -> ${out}`);
}
if (showJoins) console.log(decisions.join("\n"));
