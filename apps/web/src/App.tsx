import type { Analysis } from "@jachwi/shared";
import { useState } from "react";
import { messages } from "@/copy";
import { analyze } from "@/lib/api";
import type { Page } from "@/lib/pages";
import { type Dates, isIsoDate } from "@/lib/timeline";
import { AnalyzingScreen } from "@/screens/analyzing";
import { ChecklistScreen } from "@/screens/checklist";
import { type ConfirmedValues, ConfirmScreen } from "@/screens/confirm";
import { UploadScreen } from "@/screens/upload";

// SPEC 6: upload, confirm the extracted values, then the checklist.
type Step =
  | { name: "upload"; error: string | null }
  | { name: "analyzing" }
  | { name: "confirm"; analysis: Analysis }
  | { name: "checklist"; analysis: Analysis; dates: Dates };

const dateOf = (v: string | undefined) => (isIsoDate(v) ? v : null);
const datesFrom = (values: ConfirmedValues): Dates => ({
  balanceDate: dateOf(values.balanceDate),
  handoverDate: dateOf(values.handoverDate),
});

export function App() {
  const [step, setStep] = useState<Step>({ name: "upload", error: null });

  const submit = async (pages: Page[]) => {
    setStep({ name: "analyzing" });
    const result = await analyze(pages.map((p) => p.blob));
    setStep(
      result.ok
        ? { name: "confirm", analysis: result.analysis }
        : { name: "upload", error: messages.errors[result.error] },
    );
  };

  switch (step.name) {
    case "upload":
      return <UploadScreen error={step.error} onSubmit={(pages) => void submit(pages)} />;
    case "analyzing":
      return <AnalyzingScreen />;
    case "confirm":
      return (
        <ConfirmScreen
          analysis={step.analysis}
          onConfirm={(values) =>
            setStep({ name: "checklist", analysis: step.analysis, dates: datesFrom(values) })
          }
        />
      );
    case "checklist":
      return (
        <ChecklistScreen
          analysis={step.analysis}
          dates={step.dates}
          onStartOver={() => setStep({ name: "upload", error: null })}
        />
      );
  }
}
