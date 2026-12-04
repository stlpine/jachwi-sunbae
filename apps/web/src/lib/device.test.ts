import { describe, expect, it } from "vitest";
import { deviceToken, newToken, recordLink } from "./device.ts";

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
};

describe("deviceToken", () => {
  it("makes a 128-bit base64url token once and keeps it", () => {
    const storage = memory();
    const first = deviceToken(storage, "");
    expect(first.token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(deviceToken(storage, "").token).toBe(first.token);
  });

  it("adopts the token from a record link", () => {
    const storage = memory();
    deviceToken(storage, "");
    const linked = newToken();
    expect(deviceToken(storage, `#d=${linked}`)).toEqual({ token: linked, fromLink: true });
    expect(deviceToken(storage, "").token).toBe(linked);
  });

  it("ignores a malformed hash", () => {
    expect(deviceToken(memory(), "#d=short").fromLink).toBe(false);
  });

  it("puts the token in the hash", () => {
    expect(recordLink("https://example.netlify.app", "abc")).toBe(
      "https://example.netlify.app/#d=abc",
    );
  });
});
