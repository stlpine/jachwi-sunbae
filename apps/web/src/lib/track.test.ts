import { describe, expect, it } from "vitest";
import { channelOf, deviceOf, firstChannel, landingUrl, timestamp } from "./track.ts";

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
};

describe("channelOf", () => {
  it("reads the utm the promotion links carry", () => {
    expect(channelOf("?utm=everytime")).toBe("everytime");
    expect(channelOf("?utm=Blind")).toBe("blind");
    expect(channelOf("")).toBeNull();
  });

  it("refuses values that could become a sheet formula", () => {
    expect(channelOf("?utm=%3DIMPORTXML(1)")).toBe("other");
    expect(channelOf(`?utm=${"a".repeat(40)}`)).toBe("other");
  });
});

describe("firstChannel", () => {
  it("remembers the first channel and uses it when the link has none", () => {
    const storage = memory();
    expect(firstChannel(storage, "kakao")).toBe("kakao");
    expect(firstChannel(storage, null)).toBe("kakao");
    expect(firstChannel(storage, "blind")).toBe("blind"); // the link wins for this visit
    expect(firstChannel(storage, null)).toBe("kakao"); // but the first one stays
  });
});

describe("landingUrl", () => {
  it("leaves out the record link's token in the hash", () => {
    const loc = { origin: "https://x.app", pathname: "/", search: "?utm=kakao" };
    expect(landingUrl({ ...loc, hash: "#d=secret" } as typeof loc)).toBe(
      "https://x.app/?utm=kakao",
    );
  });
});

describe("timestamp and device", () => {
  it("formats like the fake door", () => {
    expect(timestamp(new Date(2026, 11, 7, 9, 5, 3))).toBe("2026-12-07 09:05:03");
  });

  it("tells phones from computers", () => {
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("mobile");
    expect(deviceOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)")).toBe("desktop");
  });
});
