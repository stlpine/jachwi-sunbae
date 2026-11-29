import { describe, expect, it } from "vitest";
import {
  STANDARD_CONTRACT,
  STANDARD_CONTRACT_BASIS_IDS,
  StandardContract,
} from "./standard-contract.ts";

const { clauses, specialTerms, blanks, notices } = STANDARD_CONTRACT;

describe("STANDARD_CONTRACT", () => {
  it("matches its schema", () => {
    expect(() => StandardContract.parse(STANDARD_CONTRACT)).not.toThrow();
  });

  it("has clauses 제1조 to 제13조 in order", () => {
    expect(clauses.map((c) => c.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    for (const c of clauses) expect(c.id).toBe(`std-${c.number}`);
  });

  it("numbers paragraphs consistently with their IDs", () => {
    for (const c of clauses) {
      if (c.paragraphs.length === 1) {
        expect(c.paragraphs[0]).toMatchObject({ id: c.id, number: null });
        continue;
      }
      c.paragraphs.forEach((p, i) => {
        expect(p).toMatchObject({ id: `${c.id}-${i + 1}`, number: i + 1 });
      });
    }
  });

  it("has unique IDs", () => {
    const basisIds = [
      ...clauses.flatMap((c) => c.paragraphs.map((p) => p.id)),
      ...specialTerms.map((t) => t.id),
      ...notices.map((n) => n.id),
    ];
    expect(new Set(basisIds).size).toBe(basisIds.length);
    expect(new Set(blanks.map((b) => b.id)).size).toBe(blanks.length);
  });

  it("places every blank in a known section", () => {
    const sections = new Set([
      "header",
      "signature",
      ...clauses.map((c) => c.id),
      ...specialTerms.map((t) => t.id),
    ]);
    for (const b of blanks) expect(sections, b.id).toContain(b.section);
  });

  it("gives options to choice blanks only", () => {
    for (const b of blanks) {
      if (b.kind === "choice") expect(b.options?.length, b.id).toBeGreaterThan(1);
      else expect(b.options, b.id).toBeUndefined();
    }
  });

  it("keeps each blank group within one section", () => {
    const groups = new Map<string, Set<string>>();
    for (const b of blanks) {
      if (!b.group) continue;
      groups.set(b.group, (groups.get(b.group) ?? new Set()).add(b.section));
    }
    for (const [group, sections] of groups) expect(sections.size, group).toBe(1);
  });

  it("asks about the blanks SPEC 8.3 names", () => {
    const asked = new Set(blanks.filter((b) => b.askIfEmpty).map((b) => b.id));
    for (const id of ["deposit", "down-payment", "balance", "balance-date", "handover-date"]) {
      expect(asked).toContain(id);
    }
    expect(asked).toContain("lease-end-date");
    expect(asked).toContain("pre-move-in-repairs");
  });

  it("exposes clause, paragraph, special-term, and notice IDs as basis IDs", () => {
    for (const id of ["std-4", "std-4-3", "std-9", "std-special-1", "std-notice-3"]) {
      expect(STANDARD_CONTRACT_BASIS_IDS).toContain(id);
    }
    expect(STANDARD_CONTRACT_BASIS_IDS).not.toContain("std-4-5");
  });
});
