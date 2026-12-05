import type { Store } from "../store/store.ts";

// Usage limits (SPEC 8.3, 업로드 검사와 사용량 제한). The LLM bill is the operator's, and
// device tokens are made by browsers, so anyone can mint more: per-device limits are
// backed by per-IP limits, a global daily count, and a daily dollar budget.

export type Limits = {
  analysesPerDevice: number;
  analysesPerIp: number;
  analysesPerDay: number;
  dailyBudgetUsd: number;
  maxConcurrent: number;
  photosPerAnalysis: number;
  photosPerIp: number;
  defectsPerAnalysis: number;
  requestsPerMinute: number;
};

export const DEFAULT_LIMITS: Limits = {
  analysesPerDevice: 5,
  analysesPerIp: 30,
  analysesPerDay: 200,
  dailyBudgetUsd: 5,
  maxConcurrent: 2,
  photosPerAnalysis: 60,
  photosPerIp: 300,
  defectsPerAnalysis: 100,
  requestsPerMinute: 120,
};

const ENV_NAMES: Record<keyof Limits, string> = {
  analysesPerDevice: "LIMIT_ANALYSES_PER_DEVICE",
  analysesPerIp: "LIMIT_ANALYSES_PER_IP",
  analysesPerDay: "LIMIT_ANALYSES_PER_DAY",
  dailyBudgetUsd: "LIMIT_DAILY_BUDGET_USD",
  maxConcurrent: "LIMIT_CONCURRENT_ANALYSES",
  photosPerAnalysis: "LIMIT_PHOTOS_PER_ANALYSIS",
  photosPerIp: "LIMIT_PHOTOS_PER_IP",
  defectsPerAnalysis: "LIMIT_DEFECTS_PER_ANALYSIS",
  requestsPerMinute: "LIMIT_REQUESTS_PER_MINUTE",
};

export function limitsFromEnv(env: Record<string, string | undefined>): Limits {
  const limits = { ...DEFAULT_LIMITS };
  for (const key of Object.keys(ENV_NAMES) as (keyof Limits)[]) {
    const raw = env[ENV_NAMES[key]];
    if (raw === undefined || raw === "") continue;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) throw new Error(`${ENV_NAMES[key]} must be a number`);
    limits[key] = value;
  }
  return limits;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export type Refusal = "rate_limited" | "daily_limit" | "llm_busy" | "too_many";
export type Admission = { ok: true; release: () => void } | { ok: false; code: Refusal };

export class Guard {
  readonly limits: Limits;
  readonly #store: Store;
  readonly #now: () => Date;
  #running = 0;

  constructor(store: Store, limits: Limits = DEFAULT_LIMITS, now: () => Date = () => new Date()) {
    this.#store = store;
    this.limits = limits;
    this.#now = now;
  }

  // Checked before an upload is read, so a refused request costs nothing.
  admitAnalysis(device: string, ip: string): Admission {
    const since = new Date(this.#now().getTime() - DAY_MS);
    const s = this.#store;
    const l = this.limits;
    if (s.countEvents("analysis", since) >= l.analysesPerDay) return refuse("daily_limit");
    if (s.llmCostSince(since) >= l.dailyBudgetUsd) return refuse("daily_limit");
    if (s.countEvents("analysis", since, { device }) >= l.analysesPerDevice) {
      return refuse("rate_limited");
    }
    if (s.countEvents("analysis", since, { ip }) >= l.analysesPerIp) return refuse("rate_limited");
    if (this.#running >= l.maxConcurrent) return refuse("llm_busy");
    // Counted when admitted, not when it succeeds, so failing requests can't be retried forever.
    s.recordEvent("analysis", device, ip);
    this.#running += 1;
    let released = false;
    return {
      ok: true,
      release: () => {
        if (released) return;
        released = true;
        this.#running -= 1;
      },
    };
  }

  admitPhoto(device: string, ip: string, analysisId: string): Admission {
    const since = new Date(this.#now().getTime() - DAY_MS);
    if (this.#store.countPhotos(analysisId) >= this.limits.photosPerAnalysis)
      return refuse("too_many");
    if (this.#store.countEvents("photo", since, { ip }) >= this.limits.photosPerIp) {
      return refuse("rate_limited");
    }
    this.#store.recordEvent("photo", device, ip);
    return { ok: true, release: () => {} };
  }

  admitDefect(analysisId: string): boolean {
    return this.#store.countDefects(analysisId) < this.limits.defectsPerAnalysis;
  }
}

const refuse = (code: Refusal): Admission => ({ ok: false, code });

// Every route, per IP: a fixed one-minute window kept in memory.
export class RequestRate {
  readonly #max: number;
  readonly #windowMs: number;
  readonly #now: () => number;
  readonly #hits = new Map<string, { start: number; count: number }>();

  constructor(max = 120, windowMs = 60_000, now: () => number = Date.now) {
    this.#max = max;
    this.#windowMs = windowMs;
    this.#now = now;
  }

  allow(ip: string): boolean {
    const now = this.#now();
    if (this.#hits.size > 10_000) {
      for (const [key, hit] of this.#hits)
        if (now - hit.start >= this.#windowMs) this.#hits.delete(key);
    }
    const hit = this.#hits.get(ip);
    if (!hit || now - hit.start >= this.#windowMs) {
      this.#hits.set(ip, { start: now, count: 1 });
      return true;
    }
    hit.count += 1;
    return hit.count <= this.#max;
  }
}
