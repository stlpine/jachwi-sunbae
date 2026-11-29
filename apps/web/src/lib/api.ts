import { Analysis, AnalysisErrorCode } from "@jachwi/shared";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export type AnalyzeResult =
  | { ok: true; analysis: Analysis }
  | { ok: false; error: AnalysisErrorCode | "network" };

export async function analyze(pages: readonly Blob[]): Promise<AnalyzeResult> {
  const form = new FormData();
  pages.forEach((blob, i) => {
    form.append("pages", blob, `page-${i + 1}.jpg`);
  });
  let res: Response;
  try {
    res = await fetch(`${API_URL}/analyses`, { method: "POST", body: form });
  } catch {
    return { ok: false, error: "network" };
  }
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) {
    const parsed = Analysis.safeParse(body);
    return parsed.success
      ? { ok: true, analysis: parsed.data }
      : { ok: false, error: "analysis_failed" };
  }
  const code = AnalysisErrorCode.safeParse((body as { error?: unknown } | null)?.error);
  return { ok: false, error: code.success ? code.data : "analysis_failed" };
}
