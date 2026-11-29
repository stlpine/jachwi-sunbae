import { checkTone } from "@jachwi/shared";
import { describe, expect, it } from "vitest";
import { messages } from "./copy.ts";

// Every sentence on screen follows SPEC 5.1, like the AI output does.
const sentences: [string, string][] = [
  ...messages.intro.map((s, i): [string, string] => [`intro ${i}`, s]),
  ["uploadHint", messages.uploadHint],
  ["privacy", messages.privacy],
  ["tooManyPages", messages.tooManyPages],
  ...messages.analyzing.map((s, i): [string, string] => [`analyzing ${i}`, s]),
  ["confirmIntro", messages.confirmIntro],
  ["mismatch", messages.mismatch],
  ["standardDiff 0", messages.standardDiff(0)],
  ["standardDiff 3", messages.standardDiff(3)],
  ["nonStandard", messages.nonStandard],
  ["needsReview", messages.needsReview],
  ["emptyStage", messages.emptyStage],
  ["disclaimer", messages.disclaimer],
];

describe("UI copy", () => {
  it.each(sentences)("%s", (_, text) => {
    expect(checkTone(text)).toEqual([]);
  });

  // Errors must always tell the user what to do next.
  it.each(Object.entries(messages.errors))("error %s", (_, text) => {
    expect(checkTone(text, { requireAction: true })).toEqual([]);
  });
});
