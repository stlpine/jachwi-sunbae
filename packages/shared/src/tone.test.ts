import { describe, expect, it } from "vitest";
import { checkItemTone, checkTone, splitSentences, type ToneRule } from "./tone.ts";

const rules = (text: string, requireAction = false) =>
  checkTone(text, { requireAction }).map((i) => i.rule);

describe("splitSentences", () => {
  it("splits on sentence ends but not inside quotes or decimals", () => {
    expect(
      splitSentences('중개보수는 0.4%예요. 중개사님께 물어보세요: "이거 맞나요? 확인해 주세요."'),
    ).toEqual(["중개보수는 0.4%예요.", '중개사님께 물어보세요: "이거 맞나요? 확인해 주세요."']);
  });
});

// SPEC 5.1: each bad example breaks the rule in its row, each good example passes.
describe("SPEC 5.1 writing rules", () => {
  const bad: [string, ToneRule[]][] = [
    ["원상복구 의무가 존재함", ["not_haeyo", "unexplained_term"]],
    ["임차인(세입자)은 보증금을 돌려받아요.", ["unexplained_term"]],
    [
      "임차인은 차임을 연체 시 2기 이상이면 해지 가능하며",
      ["not_haeyo", "unexplained_term", "unexplained_term", "unexplained_term", "unexplained_term"],
    ],
    ["보증금의 일부가 공제될 수 있음", ["not_haeyo"]],
    ["월세가 밀리면 계약이 해지될 수 있어요.", ["unexplained_term"]],
    ["⚠️ 위험한 조항!", ["not_haeyo", "scare"]],
    ["이 조항은 불법입니다", ["not_haeyo", "legal_verdict"]],
    ["계약 전에 확인했어야 합니다", ["not_haeyo", "blames_user"]],
    ["미제출 시 불이익이 발생할 수 있음", ["not_haeyo", "stiff_phrase"]],
  ];
  it.each(bad)("flags %s", (text, expected) => {
    expect(rules(text)).toEqual(expected);
  });

  it("flags a sentence long enough to carry more than one point", () => {
    expect(
      rules(
        "월세를 두 번 이상 못 내면 집주인이 계약을 끝낼 수 있고 밀린 월세는 나갈 때 보증금에서 빼고 돌려받게 돼요.",
      ),
    ).toEqual(["long_sentence"]);
  });

  it("treats the colloquial name of a term like the statutory one", () => {
    const issue = (text: string) =>
      checkTone(text).flatMap((i) => (i.rule === "unexplained_term" ? [i.detail] : []));
    expect(issue("계약갱신요구권을 쓸 수 있어요.")).toEqual(["계약갱신요구권"]);
    expect(issue("계약갱신청구권을 쓸 수 있어요.")).toEqual(["계약갱신청구권"]);
    expect(issue("2년 더 살겠다고 요구할 수 있어요(계약갱신요구권).")).toEqual([]);
  });

  it("flags a task that doesn't end in something to do", () => {
    expect(rules("확인이 필요해요.", true)).toEqual(["no_next_action"]);
  });

  const good = [
    "나갈 때 방을 원래대로 돌려놔야 해요",
    "세입자(임차인)인 나는 월세를 매달 25일에 내요.",
    "월세를 두 번 이상 못 내면 집주인이 계약을 끝낼 수 있어요",
    "보증금 1,000만 원 중 최대 30만 원을 못 돌려받을 수 있어요",
    "이 문장은 바꿔 달라고 말해 보는 게 좋아요. 이유는 이래요.",
    "법에 맞지 않을 수 있는 내용이에요. 고쳐 달라고 요청할 수 있어요",
    "이 특약은 효력이 없을 수도 있어요.",
    '중개사님께 이렇게 물어보세요: "이 조항은 빼 주실 수 있나요?"',
    "이미 서명했어도 할 수 있는 게 있어요",
    "내일까지 내면 문제없어요",
    "난방을 켜고 10분 뒤 바닥이 따뜻해지는지 확인해요.", // 해지 inside another word
  ];
  it.each(good)("passes %s", (text) => {
    expect(checkTone(text)).toEqual([]);
  });

  it("lets only fixed copy say a clause may break the law", () => {
    const hedged = "법에 맞지 않을 수 있는 내용이에요. 강제 퇴실 기준을 여쭤보세요.";
    expect(checkTone(hedged)).toEqual([]);
    expect(checkTone(hedged, { generated: true }).map((i) => i.rule)).toEqual(["legal_judgment"]);
    expect(checkTone("이 특약은 효력이 없을 수도 있어요.", { generated: true })).toHaveLength(1);
    const quotesLaw = "법에서는 월세가 두 달 치 밀리면 계약을 끝낼 수 있게 해요.";
    expect(checkTone(quotesLaw, { generated: true })).toEqual([]);
  });

  it("accepts actions ending in 세요, 봐요, or a question to ask", () => {
    expect(rules("관리비에 무엇이 포함되는지 물어보세요.", true)).toEqual([]);
    expect(rules("한 번 더 확인해 봐요.", true)).toEqual([]);
    expect(rules('중개사님께 이렇게 물어보세요: "전입신고 해도 괜찮죠?"', true)).toEqual([]);
  });
});

describe("SPEC example item", () => {
  it("passes the SPEC 8.3 example item", () => {
    expect(
      checkItemTone({
        task: "보일러 같은 큰 설비는 집주인분이 고치는 걸로 바꿔 달라고 말해 보세요.",
        why: "지금 계약서대로면 보일러가 고장 났을 때 수리비를 내가 내야 해요. 큰 설비는 보통 집주인이 고쳐줘야 해요.",
      }),
    ).toEqual([]);
  });
});
