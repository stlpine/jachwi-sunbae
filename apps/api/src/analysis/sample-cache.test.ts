import type { Analysis } from "@jachwi/shared";
import { describe, expect, it, vi } from "vitest";
import { SampleCache } from "./sample-cache.ts";

const page = (base64: string) => ({ mediaType: "image/jpeg" as const, base64 });
const result = {} as Analysis;

describe("SampleCache", () => {
  it("runs once for the same pages, even when requests overlap", async () => {
    const cache = new SampleCache();
    const run = vi.fn(async () => result);
    const key = SampleCache.key([page("AAAA")], "gemini/m");
    const [a, b] = await Promise.all([cache.get(key, run), cache.get(key, run)]);
    await cache.get(key, run);
    expect(run).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
  });

  it("keys by page bytes and model", () => {
    const base = SampleCache.key([page("AAAA")], "gemini/m");
    expect(SampleCache.key([page("AAAB")], "gemini/m")).not.toBe(base);
    expect(SampleCache.key([page("AAAA")], "openai/m")).not.toBe(base);
  });

  it("forgets a failed run so the next request tries again", async () => {
    const cache = new SampleCache();
    const failing = vi.fn(async () => {
      throw new Error("llm down");
    });
    await expect(cache.get("k", failing)).rejects.toThrow("llm down");
    const ok = vi.fn(async () => result);
    await expect(cache.get("k", ok)).resolves.toBe(result);
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it("keeps only the newest entries", async () => {
    const cache = new SampleCache(1);
    const run = vi.fn(async () => result);
    await cache.get("a", run);
    await cache.get("b", run);
    await cache.get("a", run);
    expect(run).toHaveBeenCalledTimes(3);
  });
});
