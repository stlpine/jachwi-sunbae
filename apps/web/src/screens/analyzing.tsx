import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { messages } from "@/copy";

// The API answers once, at the end, so the steps here only reassure; they don't
// track real progress.
export function AnalyzingScreen() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = setInterval(
      () => setStep((s) => Math.min(s + 1, messages.analyzing.length - 1)),
      2500,
    );
    return () => clearInterval(timer);
  }, []);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-4">
      <LoaderCircle className="size-10 animate-spin text-primary" />
      <p aria-live="polite" className="text-lg font-semibold">
        {messages.analyzing[step]}
      </p>
    </main>
  );
}
