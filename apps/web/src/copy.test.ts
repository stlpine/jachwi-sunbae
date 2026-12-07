import { checkItemTone, checkTone } from "@jachwi/shared";
import { describe, expect, it } from "vitest";
import { BASIC_ITEMS, messages, ROOM_STEPS } from "./copy.ts";

// Every sentence on screen follows SPEC 5.1, like the AI output does.
const sentences: [string, string][] = [
  ...messages.intro.map((s, i): [string, string] => [`intro ${i}`, s]),
  ["uploadHint", messages.uploadHint],
  ["sampleLoaded", messages.sampleLoaded],
  ...messages.privacy.map((s, i): [string, string] => [`privacy ${i}`, s]),
  ["tooManyPages", messages.tooManyPages],
  ...messages.analyzing.map((s, i): [string, string] => [`analyzing ${i}`, s]),
  ...messages.waitTips.map((s, i): [string, string] => [`waitTip ${i}`, s]),
  ["confirmIntro", messages.confirmIntro],
  ["resumedConfirm", messages.resumedConfirm],
  ["mismatch", messages.mismatch],
  ["standardDiff 0", messages.standardDiff(0)],
  ["standardDiff 3", messages.standardDiff(3)],
  ["nonStandard", messages.nonStandard],
  ["needsReview", messages.needsReview],
  ["emptyStage", messages.emptyStage],
  ["disclaimer", messages.disclaimer],
  ["noDates", messages.noDates],
  ["protectedNow", messages.protectedNow],
  ["loading", messages.loading],
  ["linkNote", messages.linkNote],
  ["linkCopied", messages.linkCopied],
  ["roomCardIntro", messages.roomCardIntro],
  ["photoTip", messages.photoTip],
  ["photoTime", messages.photoTime],
  ["roomDone", messages.roomDone(9)],
  ["noDefects", messages.noDefects],
  ["sendDefects", messages.sendDefects],
  ["defectsCopied", messages.defectsCopied],
  ["sampleResult", messages.sampleResult],
  ...ROOM_STEPS.map((step): [string, string] => [`room ${step.id} how`, step.how]),
  ...ROOM_STEPS.flatMap((step) =>
    step.defects.map((d): [string, string] => [`room ${step.id} defect`, `${d.text}.`]),
  ),
  ...(
    [
      { name: "before_balance", days: 12 },
      { name: "balance_day", alsoMoveIn: false },
      { name: "balance_day", alsoMoveIn: true },
      { name: "before_move_in", days: 3 },
      { name: "move_in_day" },
      { name: "first_week", day: 2 },
      { name: "settled" },
    ] as const
  ).map((phase): [string, string] => [
    `today ${phase.name} ${JSON.stringify(phase)}`,
    messages.today(phase) ?? "",
  ]),
];

describe("UI copy", () => {
  // 기본 항목 follow the same rules as items made from the contract.
  it.each(BASIC_ITEMS.map((i) => [i.id, i] as const))("basic item %s", (_, item) => {
    expect(checkItemTone(item)).toEqual([]);
  });

  it.each(sentences)("%s", (_, text) => {
    expect(checkTone(text)).toEqual([]);
  });

  // Errors must always tell the user what to do next.
  it.each([
    ...Object.entries(messages.errors),
    ["saveFailed", messages.saveFailed],
    ["photoFailed", messages.photoFailed],
  ])("error %s", (_, text) => {
    expect(checkTone(text, { requireAction: true })).toEqual([]);
  });
});
