import { checkItemTone, checkTone } from "@jachwi/shared";
import { STANDARD_CONTRACT } from "@jachwi/shared/reference";
import { describe, expect, it } from "vitest";
import { ITEM_TEMPLATES, MISSING_QUESTIONS } from "./clause-types.ts";
import {
  amountConflictItems,
  emptyBlankItems,
  missingContentItems,
  removedSpecialTermItems,
} from "./rule-items.ts";

// All fixed copy the rules produce must pass the tone checker (SPEC 5.1).
describe("rule copy", () => {
  it.each(ITEM_TEMPLATES.map((t) => [t.id, t.task]))("template %s", (_, task) => {
    expect(checkTone(task, { requireAction: true })).toEqual([]);
  });

  it.each(MISSING_QUESTIONS.map((q) => [q.id, q.why]))("missing-content reason %s", (_, why) => {
    expect(checkTone(why)).toEqual([]);
  });

  it("writes rule items that pass", () => {
    const items = [
      ...emptyBlankItems(STANDARD_CONTRACT.blanks.filter((b) => b.askIfEmpty)),
      ...missingContentItems({ types: new Set() }),
      ...amountConflictItems([
        "deposit",
        "downPayment",
        "interimPayment",
        "balance",
        "monthlyRent",
      ]),
      ...removedSpecialTermItems(["std-special-1"], true),
      ...removedSpecialTermItems(["std-special-1"], false),
    ];
    for (const item of items) expect(checkItemTone(item), item.id).toEqual([]);
  });

  it("asks to put the 전입신고 term back only on a standard-form contract", () => {
    expect(removedSpecialTermItems(["std-special-1"], true)[0]?.task).toContain("다시 넣어");
    expect(removedSpecialTermItems(["std-special-1"], false)[0]?.task).not.toContain("다시");
  });
});
