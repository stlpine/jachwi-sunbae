import type { StoredAnalysis } from "@jachwi/shared";
import { useEffect, useState } from "react";
import { messages } from "@/copy";
import { analyze, listAnalyses, reloadAnalysis, saveConfirmed } from "@/lib/api";
import { savePages } from "@/lib/page-store";
import type { Page } from "@/lib/pages";
import { type Dates, isIsoDate } from "@/lib/timeline";
import { trackAnalyze, trackVisit } from "@/lib/track";
import { AnalyzingScreen } from "@/screens/analyzing";
import { ChecklistScreen } from "@/screens/checklist";
import { type ConfirmedValues, ConfirmScreen } from "@/screens/confirm";
import { RoomCheckScreen } from "@/screens/room-check";
import { UploadScreen } from "@/screens/upload";

// SPEC 6: upload, confirm the extracted values, then the checklist. The latest saved
// analysis reopens where it was left.
type Step =
  | { name: "loading" }
  | { name: "upload"; error: string | null }
  | { name: "analyzing" }
  | { name: "confirm"; record: StoredAnalysis; resumed: boolean }
  | { name: "checklist"; record: StoredAnalysis }
  | { name: "room"; record: StoredAnalysis };

const dateOf = (v: string | undefined) => (isIsoDate(v) ? v : null);
const datesFrom = (values: ConfirmedValues | null): Dates => ({
  balanceDate: dateOf(values?.balanceDate),
  handoverDate: dateOf(values?.handoverDate),
});

const resume = (record: StoredAnalysis | undefined): Step =>
  !record
    ? { name: "upload", error: null }
    : record.confirmed
      ? { name: "checklist", record }
      : { name: "confirm", record, resumed: true };

export function App() {
  const [step, setStep] = useState<Step>({ name: "loading" });

  useEffect(() => {
    trackVisit();
    void listAnalyses().then((list) => {
      setStep((current) => (current.name === "loading" ? resume(list?.[0]) : current));
    });
  }, []);

  const submit = async (pages: Page[], sample: boolean) => {
    trackAnalyze(sample, pages.length);
    setStep({ name: "analyzing" });
    const result = await analyze(
      pages.map((p) => p.blob),
      sample,
    );
    // Kept on this device for "사진에서 보기"; the server doesn't keep them.
    if (result.ok) {
      savePages(
        result.record.id,
        pages.map((p) => p.blob),
      ).catch((err) => console.warn("pages not kept", err));
    }
    setStep(
      result.ok
        ? { name: "confirm", record: result.record, resumed: false }
        : { name: "upload", error: messages.errors[result.error] },
    );
  };

  const confirm = (record: StoredAnalysis, values: ConfirmedValues) => {
    setStep({ name: "checklist", record: { ...record, confirmed: values } });
    // Kept on screen either way; if this fails, a reload asks to confirm again.
    saveConfirmed(record.id, values).catch((err) => console.warn("confirm not saved", err));
  };

  // Screens save as they go; coming back, read the record again so both agree.
  const backToChecklist = async (record: StoredAnalysis) => {
    const fresh = await reloadAnalysis(record.id);
    setStep({ name: "checklist", record: fresh ?? record });
  };

  switch (step.name) {
    case "loading":
      return (
        <main className="flex min-h-dvh items-center justify-center text-muted-foreground">
          {messages.loading}
        </main>
      );
    case "upload":
      return (
        <UploadScreen error={step.error} onSubmit={(pages, sample) => void submit(pages, sample)} />
      );
    case "analyzing":
      return <AnalyzingScreen />;
    case "confirm":
      return (
        <ConfirmScreen
          analysis={step.record.analysis}
          resumed={step.resumed}
          onConfirm={(values) => confirm(step.record, values)}
          onStartOver={() => setStep({ name: "upload", error: null })}
        />
      );
    case "checklist":
      return (
        <ChecklistScreen
          record={step.record}
          dates={datesFrom(step.record.confirmed)}
          onStartOver={() => setStep({ name: "upload", error: null })}
          onRoomCheck={() =>
            void reloadAnalysis(step.record.id).then((fresh) =>
              setStep({ name: "room", record: fresh ?? step.record }),
            )
          }
        />
      );
    case "room":
      return (
        <RoomCheckScreen record={step.record} onClose={() => void backToChecklist(step.record)} />
      );
  }
}
