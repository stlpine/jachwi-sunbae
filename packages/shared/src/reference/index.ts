export * from "./standard-contract.ts";
export * from "./statutes.ts";

import { STANDARD_CONTRACT_BASIS_IDS } from "./standard-contract.ts";
import { STATUTE_BASIS_IDS } from "./statutes.ts";

// Every ID a checklist item's `basis` may contain (SPEC 8.3 근거 검증).
export const BASIS_IDS: ReadonlySet<string> = new Set([
  ...STANDARD_CONTRACT_BASIS_IDS,
  ...STATUTE_BASIS_IDS,
]);

import { STANDARD_CONTRACT } from "./standard-contract.ts";
import { STATUTES } from "./statutes.ts";

// Human-readable title and text for a basis ID, for prompts and the UI's 근거 view.
export function describeBasis(id: string): { title: string; text: string } | null {
  for (const s of STATUTES) {
    for (const a of s.articles) {
      const p = a.paragraphs.find((x) => x.id === id);
      if (a.id === id || p) {
        const label = p?.number ? `${a.label} 제${p.number}항` : a.label;
        const text = p ? p.text : a.paragraphs.map((x) => x.text).join("\n");
        return { title: `${s.name} ${label}(${a.title})`, text };
      }
    }
  }
  for (const c of STANDARD_CONTRACT.clauses) {
    const p = c.paragraphs.find((x) => x.id === id);
    if (c.id === id || p) {
      const label = p?.number ? `제${c.number}조 제${p.number}항` : `제${c.number}조`;
      const text = p ? p.text : c.paragraphs.map((x) => x.text).join("\n");
      return { title: `표준계약서 ${label}(${c.title})`, text };
    }
  }
  const special = STANDARD_CONTRACT.specialTerms.find((t) => t.id === id);
  if (special) return { title: "표준계약서 특약사항", text: special.text };
  const notice = STANDARD_CONTRACT.notices.find((n) => n.id === id);
  if (notice) return { title: `표준계약서 중요확인사항: ${notice.title}`, text: notice.text };
  return null;
}
