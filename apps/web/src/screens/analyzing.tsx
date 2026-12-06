import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { labels, messages } from "@/copy";

// The API answers once, at the end, so the steps here only reassure; they don't
// track real progress. Tips fill the rest of the wait (SPEC 6).
export function AnalyzingScreen() {
  const [step, setStep] = useState(0);
  const [tip, setTip] = useState(0);
  useEffect(() => {
    const steps = setInterval(
      () => setStep((s) => Math.min(s + 1, messages.analyzing.length - 1)),
      2500,
    );
    const tips = setInterval(() => setTip((t) => (t + 1) % messages.waitTips.length), 6000);
    return () => {
      clearInterval(steps);
      clearInterval(tips);
    };
  }, []);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-5">
      <LoaderCircle className="size-10 animate-spin text-primary" />
      <p aria-live="polite" className="text-lg font-semibold">
        {messages.analyzing[step]}
      </p>
      <section className="w-full rounded-xl bg-muted p-4">
        <p className="text-sm font-semibold text-primary">{labels.waitTipTitle}</p>
        <p key={tip} className="mt-2 min-h-12 text-sm leading-relaxed animate-in fade-in">
          {messages.waitTips[tip]}
        </p>
      </section>
    </main>
  );
}
