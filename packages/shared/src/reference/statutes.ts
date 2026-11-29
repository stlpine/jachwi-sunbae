import { z } from "zod";
import civil from "./statutes/civil.json" with { type: "json" };
import hlpa from "./statutes/hlpa.json" with { type: "json" };
import hlpaDecree from "./statutes/hlpa-decree.json" with { type: "json" };

// Statute text for basis citations, generated from 국가법령정보센터 PDFs by
// scripts/parse-statutes.ts (sources in packages/shared/reference/).
//
// IDs: <law>-<조>[_<의>][-<항>]. hlpa-6_3-1 is 주택임대차보호법 제6조의3 제1항;
// civil-623 is 민법 제623조. Laws: civil (민법), hlpa (주택임대차보호법),
// hlpa-decree (주택임대차보호법 시행령).
const ID = /^[a-z-]+-\d+(_\d+)?(-\d+)?$/;

export const StatuteParagraph = z.object({
  id: z.string().regex(ID),
  number: z.number().int().positive().nullable(), // 항 number; null when the article has one
  text: z.string().min(1), // items (호, 목) are newline-separated
});

export const StatuteArticle = z.object({
  id: z.string().regex(ID),
  label: z.string().regex(/^제\d+조(의\d+)?$/),
  title: z.string().min(1),
  paragraphs: z.array(StatuteParagraph).min(1),
});
export type StatuteArticle = z.infer<typeof StatuteArticle>;

export const Statute = z.object({
  prefix: z.string(),
  name: z.string(),
  number: z.string(), // e.g. 법률 제21065호
  promulgated: z.iso.date(),
  effective: z.iso.date(),
  source: z.string(),
  articles: z.array(StatuteArticle).min(1),
});
export type Statute = z.infer<typeof Statute>;

export const STATUTES: readonly Statute[] = [civil, hlpa, hlpaDecree].map((s) => Statute.parse(s));

// Every ID a checklist item may cite from the statutes.
export const STATUTE_BASIS_IDS: ReadonlySet<string> = new Set(
  STATUTES.flatMap((s) => s.articles.flatMap((a) => [a.id, ...a.paragraphs.map((p) => p.id)])),
);
