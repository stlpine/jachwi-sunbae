import { describe, expect, it } from "vitest";
import { BASIS_IDS } from "./index.ts";
import { STATUTE_BASIS_IDS, STATUTES } from "./statutes.ts";

const byPrefix = (prefix: string) => {
  const statute = STATUTES.find((s) => s.prefix === prefix);
  if (!statute) throw new Error(`missing statute ${prefix}`);
  return statute;
};
const paragraph = (id: string) =>
  STATUTES.flatMap((s) => s.articles.flatMap((a) => a.paragraphs)).find((p) => p.id === id);

describe("STATUTES", () => {
  it("covers 민법 제618조~제654조 without the deleted 제651조", () => {
    const labels = byPrefix("civil").articles.map((a) => a.label);
    expect(labels).toHaveLength(36);
    expect(labels[0]).toBe("제618조");
    expect(labels.at(-1)).toBe("제654조");
    expect(labels).not.toContain("제651조");
  });

  it("keeps every article of 주택임대차보호법 and its 시행령 except deleted ones", () => {
    expect(byPrefix("hlpa").articles).toHaveLength(41);
    expect(byPrefix("hlpa").articles.map((a) => a.label)).not.toContain("제5조");
    expect(byPrefix("hlpa-decree").articles).toHaveLength(35);
  });

  it("derives IDs from labels and paragraph numbers", () => {
    for (const s of STATUTES) {
      for (const a of s.articles) {
        const [, n, sub] = a.label.match(/^제(\d+)조(?:의(\d+))?$/) ?? [];
        expect(a.id).toBe(`${s.prefix}-${n}${sub ? `_${sub}` : ""}`);
        if (a.paragraphs.length === 1 && a.paragraphs[0]?.number === null) {
          expect(a.paragraphs[0].id).toBe(a.id);
        } else {
          a.paragraphs.forEach((p, i) => {
            expect(p.id).toBe(`${a.id}-${i + 1}`);
          });
        }
      }
    }
  });

  it("has unique IDs across all statutes", () => {
    const ids = STATUTES.flatMap((s) => s.articles.flatMap((a) => a.paragraphs.map((p) => p.id)));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("leaves out amendment history and page furniture", () => {
    for (const s of STATUTES) {
      for (const p of s.articles.flatMap((a) => a.paragraphs)) {
        expect(p.text, p.id).not.toMatch(
          /<(개정|신설)|\[(전문개정|본조신설)|법제처|국가법령정보센터/,
        );
      }
    }
  });

  it("contains the articles the checklist leans on", () => {
    expect(paragraph("civil-623")?.text).toContain("사용, 수익에 필요한 상태를 유지하게 할 의무");
    expect(paragraph("hlpa-3-1")?.text).toContain("그 다음 날부터 제삼자에 대하여 효력이 생긴다");
    expect(paragraph("hlpa-6_3-1")?.text).toContain(
      "8. 임대인(임대인의 직계존속ㆍ직계비속을 포함한다)",
    );
    expect(paragraph("hlpa-7-2")?.text).toContain("20분의 1");
    expect(paragraph("hlpa-decree-11")?.text).toContain("서울특별시: 1억6천500만원");
  });

  it("records each statute's edition", () => {
    expect(byPrefix("hlpa")).toMatchObject({ number: "법률 제21065호", effective: "2026-01-02" });
    expect(byPrefix("civil")).toMatchObject({ number: "법률 제21454호", effective: "2026-03-17" });
    expect(byPrefix("hlpa-decree")).toMatchObject({ effective: "2026-07-01" });
  });
});

describe("BASIS_IDS", () => {
  it("accepts the SPEC 8.3 example and standard contract IDs, and rejects unknown ones", () => {
    expect(BASIS_IDS).toContain("civil-623");
    expect(BASIS_IDS).toContain("hlpa-6_3");
    expect(BASIS_IDS).toContain("std-4-3");
    expect(BASIS_IDS).not.toContain("civil-651");
    expect(BASIS_IDS).not.toContain("hlpa-99");
    expect(BASIS_IDS.size).toBeGreaterThan(STATUTE_BASIS_IDS.size);
  });
});
