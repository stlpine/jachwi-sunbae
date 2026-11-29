import type { Analysis } from "@jachwi/shared";
import { useState } from "react";
import { messages } from "@/copy";
import { analyze } from "@/lib/api";
import type { Page } from "@/lib/pages";
import { AnalyzingScreen } from "@/screens/analyzing";
import { ChecklistScreen } from "@/screens/checklist";
import { ConfirmScreen } from "@/screens/confirm";
import { UploadScreen } from "@/screens/upload";

// SPEC 6: upload, confirm the extracted values, then the checklist.
type Step =
  | { name: "upload"; error: string | null }
  | { name: "analyzing" }
  | { name: "confirm"; analysis: Analysis }
  | { name: "checklist"; analysis: Analysis };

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
      // Confirmed values aren't used yet; they will set the 잔금 날 and 입주 날 dates.
      return (
        <ConfirmScreen
          analysis={step.analysis}
          onConfirm={() => setStep({ name: "checklist", analysis: step.analysis })}
        />
      );
    case "checklist":
      return (
        <ChecklistScreen
          analysis={step.analysis}
          onStartOver={() => setStep({ name: "upload", error: null })}
        />
      );
  }
}
