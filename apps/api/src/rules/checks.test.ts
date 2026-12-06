import type { ChecklistItem, ClauseType } from "@jachwi/shared";
import { BASIS_IDS } from "@jachwi/shared/reference";
import { describe, expect, it } from "vitest";
import { buildContract } from "../fixtures/sample-contract.ts";
import { findEmptyBlanks } from "./blanks.ts";
import {
  alsoTypes,
  basisAllowed,
  ITEM_TEMPLATES,
  keywordTypes,
  missingQuestions,
  templatesFor,
  typesAgree,
} from "./clause-types.ts";
import { OcrDocument } from "./ocr.ts";
import { validateItem } from "./validate-item.ts";

const FILLED = {
  "lease-type": "보증금 있는 월세",
  "contract-kind": "신규 계약",
  address: "서울특별시 관악구 신림로 123",
  "leased-part": "301호",
  "unpaid-taxes": "없음",
  "senior-fixed-dates": "해당 없음",
  deposit: "10000000",
  "down-payment": "1000000",
  balance: "9000000",
  "balance-date": "2026-02-27",
  "monthly-rent": "500000",
  "rent-day": "25",
  "maintenance-fee-total": "70000",
  "handover-date": "2026-02-27",
  "lease-end-date": "2028-02-26",
  "pre-move-in-repairs": "없음",
  "move-in-report-date": "2026-02-27",
  "tax-threshold": "1000000",
  "demolition-plan": "없음",
  "contract-date": "2026-02-20",
};
const ids = (blanks: { id: string }[]) => blanks.map((b) => b.id);

describe("findEmptyBlanks", () => {
  it("asks nothing when every important blank is filled", () => {
    expect(findEmptyBlanks(FILLED, "monthly_with_deposit")).toEqual([]);
  });

  it("asks about an empty deposit and an empty repair box", () => {
    const empty = findEmptyBlanks(
      { ...FILLED, deposit: "", "pre-move-in-repairs": null },
      "monthly_with_deposit",
    );
    expect(ids(empty)).toEqual(["deposit", "pre-move-in-repairs"]);
  });

  it("skips rent blanks for 전세", () => {
    const { "monthly-rent": _, "rent-day": __, ...jeonse } = FILLED;
    expect(findEmptyBlanks(jeonse, "jeonse")).toEqual([]);
    expect(ids(findEmptyBlanks(jeonse, "monthly"))).toEqual(["monthly-rent", "rent-day"]);
  });

  it("asks once per group and accepts any blank in the group", () => {
    const { "maintenance-fee-total": _, ...noFee } = FILLED;
    expect(ids(findEmptyBlanks(noFee, "monthly"))).toEqual(["maintenance-fee-total"]);
    expect(
      findEmptyBlanks({ ...noFee, "maintenance-fee-method": "세대별 사용량" }, "monthly"),
    ).toEqual([]);
  });
});

describe("clause types", () => {
  it("classifies by keyword", () => {
    expect(keywordTypes("퇴실 시 청소비 30만원은 임차인이 부담한다.")).toEqual(
      new Set(["cleaning_fee"]),
    );
    expect(keywordTypes("보일러 등 수리 비용은 임차인 부담")).toEqual(new Set(["repairs"]));
    expect(keywordTypes("임차인은 전입신고를 하지 않기로 한다.")).toEqual(
      new Set(["move_in_report"]),
    );
  });

  // Special terms 6 to 8 of the sample contract (a non-standard form).
  it("gives move-out, renewal and late-rent terms a type with items", () => {
    const terms: [string, ClauseType][] = [
      [
        "6.계약 만기전 퇴실시 임차인은 다음 세입자 입주시까지 월차임과 관리비,중개보수를 부담한다.",
        "early_termination",
      ],
      [
        "7.계약 만기일 2개월전 임대인에게 퇴실통보를 해야하며, 미 통보시 자동연장으로 간주한다.(묵시적 갱신).",
        "renewal",
      ],
      [
        "8.월 차임금 2개월이상 연체시 본 계약은 자동 해약되며 임차인은 민,형사상 책임을 진다(강제퇴실 등)",
        "rent_arrears",
      ],
      // A second contract on the same form.
      ["10.임차인은 만기 1~2달 까지 임대인에게 연장 및 퇴실 여부를 협의 하기로 한다.", "renewal"],
      ["8. 애완동물사육금지, 호실내 흡연금지", "pets"],
    ];
    for (const [text, type] of terms) {
      expect(keywordTypes(text)).toContain(type);
      expect(templatesFor(type).length).toBeGreaterThan(0);
    }
  });

  it("brings in 청소비 items from a clause about something else", () => {
    expect(alsoTypes("9. 중도퇴실 및 만기퇴실시 퇴실청소비 10만원은 임차인이 부담한다.")).toEqual([
      "cleaning_fee",
    ]);
    expect(
      alsoTypes("6.계약 만기전 퇴실시 다음 세입자 입주시까지 월차임과 관리비를 부담한다."),
    ).toEqual([]);
  });

  it("cites only basis IDs that exist and are allowed for the type", () => {
    for (const t of ITEM_TEMPLATES) {
      for (const id of t.basis) {
        expect(BASIS_IDS.has(id), `${t.id}: ${id}`).toBe(true);
        expect(basisAllowed(t.type, id), `${t.id}: ${id}`).toBe(true);
      }
    }
  });

  it("only calls it a disagreement when the keywords point elsewhere", () => {
    expect(typesAgree("repairs", "보일러 고장 시 수리비는 임차인이 낸다")).toBe(true);
    expect(typesAgree("pets", "보일러 고장 시 수리비는 임차인이 낸다")).toBe(false);
    expect(typesAgree("pets", "계약서에 서명한다")).toBe(true); // no keyword hit
    expect(typesAgree("other", "보일러 수리")).toBe(true);
  });

  it("limits basis IDs by type, including paragraphs", () => {
    expect(basisAllowed("repairs", "civil-623")).toBe(true);
    expect(basisAllowed("repairs", "std-4-3")).toBe(true);
    expect(basisAllowed("repairs", "hlpa-10")).toBe(true); // allowed for every type
    expect(basisAllowed("repairs", "hlpa-6_3-1")).toBe(false);
    expect(basisAllowed("renewal", "hlpa-6_3-1")).toBe(true);
    expect(basisAllowed("renewal", "hlpa-6_2")).toBe(true);
    expect(basisAllowed("renewal", "hlpa-6-1")).toBe(true);
  });

  it("only cites real IDs its type may cite in every template", () => {
    for (const t of ITEM_TEMPLATES) {
      for (const id of t.basis) {
        expect(BASIS_IDS, `${t.id} ${id}`).toContain(id);
        expect(basisAllowed(t.type, id), `${t.id} ${id}`).toBe(true);
      }
    }
  });

  it("asks about missing 관리비 and 중도해지 terms, and always about 전입신고", () => {
    const qs = (types: string[], extra = {}) =>
      missingQuestions({ types: new Set(types) as never, ...extra }).map((q) => q.id);
    expect(qs([])).toEqual([
      "move-in-report-ok",
      "maintenance-fee-contents",
      "early-termination-terms",
    ]);
    expect(qs(["maintenance_fee", "early_termination"])).toEqual(["move-in-report-ok"]);
    expect(
      qs(["maintenance_fee", "early_termination"], { multiHousehold: true, hasMortgage: true }),
    ).toEqual(["multi-household-deposits", "move-in-report-ok", "mortgage-payoff"]);
  });
});

describe("validateItem", () => {
  const boiler = "보일러 등 시설물의 고장 및 수리 비용은 임차인이 부담한다.";
  const doc = new OcrDocument(buildContract({ replace: { "std-4-3": boiler } }).lines);
  const item: ChecklistItem = {
    stage: "before_signing",
    task: "보일러 같은 큰 설비는 집주인분이 고치는 걸로 바꿔 달라고 말해 보세요.",
    signal: "red",
    why: "지금 계약서대로면 보일러가 고장 났을 때 수리비를 내가 내야 해요.",
    source_clause: boiler,
    basis: ["civil-623", "std-4-3"],
    bbox: null,
  };
  const ctx = { doc, clauseType: "repairs" as const, clauseText: boiler };

  it("keeps a well-founded item and fills in its box", () => {
    const result = validateItem(item, ctx);
    expect(result).toMatchObject({ issues: [], drop: false, needsReview: false });
    expect(result.item.signal).toBe("red");
    expect(result.item.bbox).not.toBeNull();
  });

  it("drops an item whose quote is not in the contract", () => {
    const result = validateItem(
      { ...item, source_clause: "보일러 수리는 무조건 세입자가 한다." },
      ctx,
    );
    expect(result.drop).toBe(true);
    expect(result.issues).toContain("quote_missing");
  });

  it("lowers the signal and trims basis IDs that don't exist or don't fit", () => {
    const result = validateItem({ ...item, basis: ["civil-623", "civil-999", "hlpa-6_3-1"] }, ctx);
    expect(result.issues).toEqual(["unknown_basis", "basis_out_of_scope"]);
    expect(result.item).toMatchObject({ basis: ["civil-623"], signal: "yellow" });
  });

  it("lowers the signal when nothing valid is left to cite", () => {
    const result = validateItem({ ...item, basis: ["civil-999"] }, ctx);
    expect(result.issues).toContain("no_basis");
    expect(result.item.signal).toBe("yellow");
  });

  it("lowers the signal when the LLM's clause type disagrees with the keywords", () => {
    const result = validateItem(item, { ...ctx, clauseType: "pets" });
    expect(result.issues).toContain("type_disagreement");
    expect(result.item.signal).toBe("yellow");
  });
});
