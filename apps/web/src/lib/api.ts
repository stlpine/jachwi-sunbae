import {
  AnalysisErrorCode,
  CheckResult,
  Defect,
  type NewDefect,
  RoomPhoto,
  StoredAnalyses,
  StoredAnalysis,
} from "@jachwi/shared";
import { deviceToken } from "./device.ts";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

const device = deviceToken(localStorage, location.hash);
// Drop "#d=..." from the address bar once it's saved, so it isn't shared by accident.
if (device.fromLink) history.replaceState(null, "", location.pathname + location.search);

export const DEVICE_TOKEN = device.token;
const auth = { authorization: `Bearer ${DEVICE_TOKEN}` };

export type AnalyzeResult =
  | { ok: true; record: StoredAnalysis }
  | { ok: false; error: AnalysisErrorCode | "network" | "timeout" };

// Longer than the server's worst case, so a stuck request ends with a message.
const ANALYZE_TIMEOUT_MS = 5 * 60_000;

// sample: the sample contract's fixed pages, whose result the server reuses.
export async function analyze(pages: readonly Blob[], sample = false): Promise<AnalyzeResult> {
  const form = new FormData();
  pages.forEach((blob, i) => {
    form.append("pages", blob, `page-${i + 1}.jpg`);
  });
  let res: Response;
  try {
    res = await fetch(`${API_URL}/analyses${sample ? "?sample=1" : ""}`, {
      method: "POST",
      body: form,
      headers: auth,
      signal: AbortSignal.timeout(ANALYZE_TIMEOUT_MS),
    });
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === "TimeoutError";
    return { ok: false, error: timedOut ? "timeout" : "network" };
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

async function send(method: "POST" | "DELETE", path: string, body?: BodyInit, json = false) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: json ? { ...auth, "content-type": "application/json" } : auth,
    body,
  });
  if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status}`);
  return res.status === 204 ? null : res.json();
}

export async function uploadPhoto(id: string, stepId: string, photo: Blob): Promise<RoomPhoto> {
  const form = new FormData();
  form.append("photo", photo, "photo.jpg");
  return RoomPhoto.parse(await send("POST", `/analyses/${id}/photos?step=${stepId}`, form));
}

// Photos need the device header, so <img> gets an object URL, not the API address.
export async function photoUrl(id: string, photoId: string): Promise<string> {
  const res = await fetch(`${API_URL}/analyses/${id}/photos/${photoId}`, { headers: auth });
  if (!res.ok) throw new Error(`photo ${photoId}: HTTP ${res.status}`);
  return URL.createObjectURL(await res.blob());
}

export async function deletePhoto(id: string, photoId: string): Promise<void> {
  await send("DELETE", `/analyses/${id}/photos/${photoId}`);
}

export async function addDefect(id: string, defect: NewDefect): Promise<Defect> {
  return Defect.parse(await send("POST", `/analyses/${id}/defects`, JSON.stringify(defect), true));
}

export async function deleteDefect(id: string, defectId: string): Promise<void> {
  await send("DELETE", `/analyses/${id}/defects/${defectId}`);
}

export async function reloadAnalysis(id: string): Promise<StoredAnalysis | null> {
  return (await listAnalyses())?.find((a) => a.id === id) ?? null;
}
