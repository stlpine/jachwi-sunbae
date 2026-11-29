export * from "./standard-contract.ts";
export * from "./statutes.ts";

import { STANDARD_CONTRACT_BASIS_IDS } from "./standard-contract.ts";
import { STATUTE_BASIS_IDS } from "./statutes.ts";

// Every ID a checklist item's `basis` may contain (SPEC 8.3 근거 검증).
export const BASIS_IDS: ReadonlySet<string> = new Set([
  ...STANDARD_CONTRACT_BASIS_IDS,
  ...STATUTE_BASIS_IDS,
]);
