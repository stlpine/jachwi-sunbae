import { type ContractBlank, type LeaseType, STANDARD_CONTRACT } from "@jachwi/shared/reference";

export type BlankValues = Partial<Record<string, string | null>>;

const isFilled = (v: string | null | undefined) => v != null && v.trim() !== "";

// Standard-form blanks left empty that should become 서명 전 questions (SPEC 8.3
// 빈칸 확인). Blanks for other lease types are skipped, and a group counts as filled
// when any one of its blanks is. leaseType null means unknown: nothing is skipped.
export function findEmptyBlanks(values: BlankValues, leaseType: LeaseType | null): ContractBlank[] {
  const relevant = STANDARD_CONTRACT.blanks.filter(
    (b) => b.askIfEmpty && (!leaseType || !b.appliesTo || b.appliesTo.includes(leaseType)),
  );
  const filledGroups = new Set(
    relevant.filter((b) => b.group && isFilled(values[b.id])).map((b) => b.group),
  );
  const reported = new Set<string>();
  return relevant.filter((b) => {
    if (isFilled(values[b.id])) return false;
    if (!b.group) return true;
    if (filledGroups.has(b.group) || reported.has(b.group)) return false;
    reported.add(b.group); // one question per group
    return true;
  });
}
