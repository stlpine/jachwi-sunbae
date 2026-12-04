import type { Analysis } from "@jachwi/shared";
import { describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { deviceKey, Store } from "../store/store.ts";

const TOKEN = "dGVzdC10b2tlbi0xMjM0NTY3OA";
const OTHER = "b3RoZXItdG9rZW4tMTIzNDU2Nzg";
const auth = (token = TOKEN) => ({ authorization: `Bearer ${token}` });
const ANALYSIS: Analysis = {
  sample: false,
  standardBased: false,
  differences: { changed: 0, added: 0, missing: [] },
  values: [],
  monthlyCost: null,
  items: [],
  uncoveredLines: 0,
};

function setup() {
  const store = new Store(":memory:");
  const { id } = store.addAnalysis(deviceKey(TOKEN), ANALYSIS);
  return { app: buildApp({ corsOrigin: "http://localhost:5173", store }), id };
}

describe("records", () => {
  it("lists this device's analyses", async () => {
    const { app, id } = setup();
    const mine = await app.inject({ method: "GET", url: "/analyses", headers: auth() });
    expect(mine.json().map((s: { id: string }) => s.id)).toEqual([id]);
    const theirs = await app.inject({ method: "GET", url: "/analyses", headers: auth(OTHER) });
    expect(theirs.json()).toEqual([]);
  });

  it("rejects requests without a valid token", async () => {
    const { app } = setup();
    for (const authorization of [undefined, "Bearer short", "Basic abc"]) {
      const res = await app.inject({
        method: "GET",
        url: "/analyses",
        headers: authorization ? { authorization } : {},
      });
      expect(res.statusCode).toBe(401);
    }
  });

  it("saves confirmed values and checkmarks", async () => {
    const { app, id } = setup();
    const confirmed = await app.inject({
      method: "PUT",
      url: `/analyses/${id}/confirmed`,
      headers: auth(),
      payload: { balanceDate: "2027-02-20", handoverDate: "2027-02-27" },
    });
    expect(confirmed.statusCode).toBe(200);
    const check = await app.inject({
      method: "PUT",
      url: `/analyses/${id}/checks/basic-meters`,
      headers: auth(),
      payload: { done: true },
    });
    expect(check.json().doneAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const [stored] = (
      await app.inject({ method: "GET", url: "/analyses", headers: auth() })
    ).json();
    expect(stored.confirmed).toEqual({ balanceDate: "2027-02-20", handoverDate: "2027-02-27" });
    expect(Object.keys(stored.done)).toEqual(["basic-meters"]);
  });

  it("hides other devices' analyses", async () => {
    const { app, id } = setup();
    const res = await app.inject({
      method: "PUT",
      url: `/analyses/${id}/checks/basic-meters`,
      headers: auth(OTHER),
      payload: { done: true },
    });
    expect(res.statusCode).toBe(404);
  });

  it("allows PUT from the web app's origin", async () => {
    const { app, id } = setup();
    const res = await app.inject({
      method: "OPTIONS",
      url: `/analyses/${id}/confirmed`,
      headers: {
        origin: "http://localhost:5173",
        "access-control-request-method": "PUT",
        "access-control-request-headers": "authorization,content-type",
      },
    });
    expect(res.statusCode).toBe(204);
    expect(res.headers["access-control-allow-methods"]).toContain("PUT");
  });
});
