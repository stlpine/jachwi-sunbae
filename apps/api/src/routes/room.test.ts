import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Analysis } from "@jachwi/shared";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { jpegHeader } from "../fixtures/images.ts";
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

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function setup() {
  const photosDir = mkdtempSync(join(tmpdir(), "jachwi-photos-"));
  dirs.push(photosDir);
  const store = new Store(":memory:", {
    photosDir,
    now: () => new Date("2027-02-27T01:23:45Z"),
  });
  const { id } = store.addAnalysis(deviceKey(TOKEN), ANALYSIS);
  return { app: buildApp({ corsOrigin: "http://localhost:5173", store }), id, photosDir };
}

function photoForm(body: Buffer = jpegHeader(), type = "image/jpeg") {
  const boundary = "----room";
  return {
    payload: Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="photo"; filename="p.jpg"\r\nContent-Type: ${type}\r\n\r\n`,
      ),
      body,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
    headers: { "content-type": `multipart/form-data; boundary=${boundary}`, ...auth() },
  };
}

describe("room check photos", () => {
  it("saves a photo with the server time and serves it back to its owner only", async () => {
    const { app, id, photosDir } = setup();
    const res = await app.inject({
      method: "POST",
      url: `/analyses/${id}/photos?step=boiler`,
      ...photoForm(),
    });
    expect(res.statusCode).toBe(200);
    const photo = res.json();
    expect(photo).toMatchObject({ stepId: "boiler", takenAt: "2027-02-27T01:23:45.000Z" });
    expect(readdirSync(photosDir)).toEqual([`${photo.id}.jpg`]);

    const mine = await app.inject({
      method: "GET",
      url: `/analyses/${id}/photos/${photo.id}`,
      headers: auth(),
    });
    expect(mine.headers["content-type"]).toBe("image/jpeg");
    expect(mine.rawPayload.equals(jpegHeader())).toBe(true);
    expect(mine.headers["x-content-type-options"]).toBe("nosniff");
    expect(mine.headers["content-security-policy"]).toContain("sandbox");
    const theirs = await app.inject({
      method: "GET",
      url: `/analyses/${id}/photos/${photo.id}`,
      headers: auth(OTHER),
    });
    expect(theirs.statusCode).toBe(404);

    const [stored] = (
      await app.inject({ method: "GET", url: "/analyses", headers: auth() })
    ).json();
    expect(stored.photos).toEqual([photo]);
  });

  it("deletes the file with the photo", async () => {
    const { app, id, photosDir } = setup();
    const photo = (
      await app.inject({ method: "POST", url: `/analyses/${id}/photos?step=walls`, ...photoForm() })
    ).json();
    const del = await app.inject({
      method: "DELETE",
      url: `/analyses/${id}/photos/${photo.id}`,
      headers: auth(),
    });
    expect(del.statusCode).toBe(204);
    expect(readdirSync(photosDir)).toEqual([]);
  });

  it("rejects files that aren't images, whatever they claim, and bad steps", async () => {
    const { app, id } = setup();
    const pdf = await app.inject({
      method: "POST",
      url: `/analyses/${id}/photos?step=walls`,
      ...photoForm(Buffer.from("<svg onload=alert(1)>"), "image/jpeg"),
    });
    expect(pdf.statusCode).toBe(415);
    const step = await app.inject({
      method: "POST",
      url: `/analyses/${id}/photos?step=../etc`,
      ...photoForm(),
    });
    expect(step.statusCode).toBe(400);
  });
});

describe("room check defects", () => {
  it("adds and removes a defect", async () => {
    const { app, id } = setup();
    const add = await app.inject({
      method: "POST",
      url: `/analyses/${id}/defects`,
      headers: auth(),
      payload: { stepId: "boiler", text: "난방이 안 돼요", urgent: true },
    });
    const defect = add.json();
    expect(defect).toMatchObject({ stepId: "boiler", text: "난방이 안 돼요", urgent: true });
    const del = await app.inject({
      method: "DELETE",
      url: `/analyses/${id}/defects/${defect.id}`,
      headers: auth(),
    });
    expect(del.statusCode).toBe(204);
    const [stored] = (
      await app.inject({ method: "GET", url: "/analyses", headers: auth() })
    ).json();
    expect(stored.defects).toEqual([]);
  });

  it("refuses another device", async () => {
    const { app, id } = setup();
    const res = await app.inject({
      method: "POST",
      url: `/analyses/${id}/defects`,
      headers: auth(OTHER),
      payload: { stepId: "boiler", text: "난방이 안 돼요", urgent: true },
    });
    expect(res.statusCode).toBe(404);
  });
});
