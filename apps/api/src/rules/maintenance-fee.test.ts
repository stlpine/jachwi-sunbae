import { checkItemTone, checkTone, formatWon } from "@jachwi/shared";
import { BASIS_IDS } from "@jachwi/shared/reference";
import { describe, expect, it } from "vitest";
import { basisAllowed } from "./clause-types.ts";
import { maintenanceFeeItems, monthlyCost } from "./maintenance-fee.ts";

describe("formatWon", () => {
  it.each([
    [570_000, "57만 원"],
    [75_000, "7만 5,000원"],
    [5_000, "5,000원"],
    [12_500_000, "1,250만 원"],
  ])("%d -> %s", (won, text) => {
    expect(formatWon(won)).toBe(text);
  });
});

describe("monthlyCost", () => {
  it("adds a fixed 관리비 to the rent", () => {
    const cost = monthlyCost({ "monthly-rent": "500000", "maintenance-fee-total": "70000" });
    expect(cost).toEqual({
      rent: 500_000,
      maintenanceFee: 70_000,
      total: 570_000,
      sentences: [
        "한 달에 실제로 내는 돈은 57만 원이에요.",
        "월세 50만 원에 관리비 7만 원이 더해져요.",
      ],
    });
  });

  it("reads amounts written the way people write them", () => {
    expect(
      monthlyCost({ "monthly-rent": "오십만원", "maintenance-fee-total": "7만 원" })?.total,
    ).toBe(570_000);
  });

  it("asks about 관리비 when it isn't a fixed amount", () => {
    const cost = monthlyCost({
      "monthly-rent": "500000",
      "maintenance-fee-method": "세대별 사용량",
    });
    expect(cost).toMatchObject({ total: null, maintenanceFee: null });
    expect(cost?.sentences.at(-1)).toBe("관리비가 한 달에 보통 얼마 나오는지 물어보세요.");
  });

  it("shows only 관리비 for a 전세 contract", () => {
    expect(monthlyCost({ "maintenance-fee-total": "100000" })?.sentences).toEqual([
      "한 달에 내는 관리비는 10만 원이에요.",
    ]);
  });

  it("has nothing to say when neither amount is known", () => {
    expect(monthlyCost({})).toBeNull();
  });

  it("writes copy that passes the tone checker", () => {
    const cases = [
      { "monthly-rent": "500000", "maintenance-fee-total": "75000" },
      { "monthly-rent": "500000" },
      { "maintenance-fee-total": "100000" },
    ];
    for (const values of cases) {
      for (const s of monthlyCost(values)?.sentences ?? []) expect(checkTone(s), s).toEqual([]);
    }
  });
});

describe("maintenanceFeeItems", () => {
  it("asks for a breakdown of a fixed 관리비 of 10만 원 or more", () => {
    const [item] = maintenanceFeeItems({ "maintenance-fee-total": "120000" });
    expect(item).toMatchObject({
      id: "maintenance-fee-breakdown",
      stage: "before_signing",
      signal: "yellow",
    });
    expect(item?.why).toContain("한 달 12만 원이에요");
  });

  it("applies from exactly 10만 원", () => {
    expect(maintenanceFeeItems({ "maintenance-fee-total": "100000" })).toHaveLength(1);
    expect(maintenanceFeeItems({ "maintenance-fee-total": "99000" })).toEqual([]);
  });

  it("stays quiet when the breakdown is written or the fee isn't fixed", () => {
    expect(
      maintenanceFeeItems({
        "maintenance-fee-total": "120000",
        "maintenance-fee-breakdown": "일반관리비 5만 원, 인터넷 2만 원, 수도 5만 원",
      }),
    ).toEqual([]);
    expect(maintenanceFeeItems({ "maintenance-fee-method": "세대별 사용량" })).toEqual([]);
  });

  it("cites a real basis it may cite and passes the tone checker", () => {
    const [item] = maintenanceFeeItems({ "maintenance-fee-total": "120000" });
    if (!item) throw new Error("expected an item");
    for (const id of item.basis) {
      expect(BASIS_IDS).toContain(id);
      expect(basisAllowed("maintenance_fee", id)).toBe(true);
    }
    expect(checkItemTone(item)).toEqual([]);
  });
});
