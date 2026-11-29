import { describe, expect, it } from "vitest";
import { ChecklistItem } from "./checklist.ts";

const boilerItem = {
  stage: "before_signing",
  task: "보일러 같은 큰 설비는 집주인분이 고치는 걸로 바꿔 달라고 말해 보세요.",
  signal: "red",
  why: "지금 계약서대로면 보일러가 고장 났을 때 수리비를 내가 내야 해요.",
  source_clause: "보일러 등 시설물의 고장 및 수리 비용은 임차인이 부담한다.",
  basis: ["civil-623"],
  bbox: [120, 840, 980, 910],
};

describe("ChecklistItem", () => {
  it("accepts the SPEC 8.3 example", () => {
    expect(ChecklistItem.safeParse(boilerItem).success).toBe(true);
  });

  it("rejects an unknown stage", () => {
    expect(ChecklistItem.safeParse({ ...boilerItem, stage: "move_out" }).success).toBe(false);
  });
});
