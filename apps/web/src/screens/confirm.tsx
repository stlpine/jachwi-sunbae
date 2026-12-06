import type { Analysis, ValueCheck } from "@jachwi/shared";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FIELD_LABELS, labels, messages } from "@/copy";
import { formatValue, isDateField } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ConfirmedValues = Record<string, string>;

// The value to start from: the OCR reading when the LLM missed it, else the LLM's.
const initialValue = (v: ValueCheck) => String(v.status === "llm_missing" ? v.ocr : (v.llm ?? ""));

function ValueRow({
  check,
  value,
  onChange,
}: {
  check: ValueCheck;
  value: string;
  onChange: (value: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const label = FIELD_LABELS[check.field] ?? check.field;

  if (check.status === "mismatch") {
    const options = [
      { key: labels.llmValue, raw: String(check.llm) },
      { key: labels.ocrValue, raw: String(check.ocr) },
    ];
    return (
      <li className="space-y-2 rounded-xl bg-signal-yellow-bg p-3">
        <p className="font-semibold">{label}</p>
        <p className="text-sm text-signal-yellow">{messages.mismatch}</p>
        <div className="grid grid-cols-2 gap-2">
          {options.map((o) => (
            <button
              key={o.key}
              type="button"
              onClick={() => onChange(o.raw)}
              className={cn(
                "rounded-lg border bg-background p-2 text-left",
                value === o.raw && "border-primary ring-2 ring-primary/30",
              )}
            >
              <span className="block text-xs text-muted-foreground">{o.key}</span>
              <span className="font-semibold">
                {formatValue(check.field, Number.isNaN(Number(o.raw)) ? o.raw : Number(o.raw))}
              </span>
            </button>
          ))}
        </div>
      </li>
    );
  }

  return (
    <li className="flex items-center justify-between gap-3 border-b py-3 last:border-0">
      <span className="text-muted-foreground">{label}</span>
      {editing ? (
        <Input
          autoFocus
          type={isDateField(check.field) ? "date" : "text"}
          inputMode={isDateField(check.field) ? undefined : "numeric"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => setEditing(false)}
          className="max-w-40 text-right"
        />
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="flex items-baseline gap-2"
        >
          <span className="font-semibold">
            {formatValue(
              check.field,
              value === "" ? null : Number.isNaN(Number(value)) ? value : Number(value),
            )}
          </span>
          <span className="text-xs text-primary">{labels.edit}</span>
        </button>
      )}
    </li>
  );
}

export function ConfirmScreen({
  analysis,
  resumed,
  onConfirm,
  onStartOver,
}: {
  analysis: Analysis;
  // Reopened from an earlier visit rather than just analyzed.
  resumed: boolean;
  onConfirm: (values: ConfirmedValues) => void;
  onStartOver: () => void;
}) {
  const [values, setValues] = useState<ConfirmedValues>(() =>
    Object.fromEntries(
      analysis.values.map((v) => [v.field, v.status === "mismatch" ? "" : initialValue(v)]),
    ),
  );
  const unresolved = analysis.values.some((v) => v.status === "mismatch" && !values[v.field]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-10 pb-8">
      <h1 className="text-2xl font-bold">{labels.confirmTitle}</h1>
      <p className="mt-2 text-muted-foreground">{messages.confirmIntro}</p>
      {resumed && <p className="mt-4 rounded-lg bg-muted p-3 text-sm">{messages.resumedConfirm}</p>}

      {analysis.monthlyCost && (
        <section className="mt-6 rounded-2xl bg-muted p-5">
          <p className="text-sm text-muted-foreground">{labels.monthlyCost}</p>
          {analysis.monthlyCost.sentences.map((s, i) => (
            <p key={s} className={cn(i === 0 ? "mt-1 text-lg font-bold" : "mt-1 text-sm")}>
              {s}
            </p>
          ))}
        </section>
      )}

      <ul className="mt-6 flex-1 space-y-2">
        {analysis.values.map((check) => (
          <ValueRow
            key={check.field}
            check={check}
            value={values[check.field] ?? ""}
            onChange={(v) => setValues({ ...values, [check.field]: v })}
          />
        ))}
      </ul>

      <Button
        size="lg"
        className="mt-8 h-14 w-full text-base"
        disabled={unresolved}
        onClick={() => onConfirm(values)}
      >
        {labels.confirm}
      </Button>
      <Button variant="outline" className="mt-3 h-12 w-full" onClick={onStartOver}>
        {labels.startOver}
      </Button>
    </main>
  );
}
