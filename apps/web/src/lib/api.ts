import { AnalysisErrorCode, CheckResult, StoredAnalyses, StoredAnalysis } from "@jachwi/shared";
import { deviceToken } from "./device.ts";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

const device = deviceToken(localStorage, location.hash);
// Drop "#d=..." from the address bar once it's saved, so it isn't shared by accident.
if (device.fromLink) history.replaceState(null, "", location.pathname + location.search);

export const DEVICE_TOKEN = device.token;
const auth = { authorization: `Bearer ${DEVICE_TOKEN}` };

export type AnalyzeResult =
  | { ok: true; record: StoredAnalysis }
  | { ok: false; error: AnalysisErrorCode | "network" };

export async function analyze(pages: readonly Blob[]): Promise<AnalyzeResult> {
  const form = new FormData();
  pages.forEach((blob, i) => {
    form.append("pages", blob, `page-${i + 1}.jpg`);
  });
  let res: Response;
  try {
    res = await fetch(`${API_URL}/analyses`, { method: "POST", body: form, headers: auth });
  } catch {
    return { ok: false, error: "network" };
  }
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) {
    const parsed = StoredAnalysis.safeParse(body);
    return parsed.success
      ? { ok: true, record: parsed.data }
      : { ok: false, error: "analysis_failed" };
  }
  const code = AnalysisErrorCode.safeParse((body as { error?: unknown } | null)?.error);
  return { ok: false, error: code.success ? code.data : "analysis_failed" };
}

// This device's analyses, newest first. Null when the server can't be reached.
export async function listAnalyses(): Promise<StoredAnalysis[] | null> {
  try {
    const res = await fetch(`${API_URL}/analyses`, { headers: auth });
    if (!res.ok) return null;
    const parsed = StoredAnalyses.safeParse(await res.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function put(path: string, body: unknown): Promise<unknown> {
  const res = await fetch(`${API_URL}${path}`, {
    method: "PUT",
    headers: { ...auth, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`PUT ${path}: HTTP ${res.status}`);
  return res.json();
}

export async function saveConfirmed(id: string, values: Record<string, string>): Promise<void> {
  await put(`/analyses/${id}/confirmed`, values);
}

// The server's check-off time, or null when unchecked. Throws when not saved.
export async function saveDone(id: string, itemId: string, done: boolean): Promise<string | null> {
  const body = await put(`/analyses/${id}/checks/${encodeURIComponent(itemId)}`, { done });
  return CheckResult.parse(body).doneAt;
}
