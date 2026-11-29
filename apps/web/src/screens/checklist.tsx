import type { Analysis } from "@jachwi/shared";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { ItemCard } from "@/components/item-card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FREE_CHECKS, labels, messages, STAGE_LABELS } from "@/copy";
import { byStage, STAGES } from "@/lib/format";

export function ChecklistScreen({
  analysis,
  onStartOver,
}: {
  analysis: Analysis;
  onStartOver: () => void;
}) {
  // Not saved yet: results live only as long as the page (storage comes later).
  const [done, setDone] = useState<Set<string>>(new Set());
  const groups = byStage(analysis.items);
  const { changed, added } = analysis.differences;
  const toggle = (id: string, value: boolean) => {
    const next = new Set(done);
    if (value) next.add(id);
    else next.delete(id);
    setDone(next);
  };

  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 pt-10 pb-12">
      <h1 className="text-2xl font-bold">{labels.checklistTitle}</h1>
      <p className="mt-2 text-muted-foreground">
        {analysis.standardBased ? messages.standardDiff(changed + added) : messages.nonStandard}
      </p>

      <Tabs defaultValue="before_signing" className="mt-6">
        <TabsList className="grid w-full grid-cols-3">
          {STAGES.map((stage) => (
            <TabsTrigger key={stage} value={stage}>
              {STAGE_LABELS[stage]} {groups[stage].length > 0 && `(${groups[stage].length})`}
            </TabsTrigger>
          ))}
        </TabsList>
        {STAGES.map((stage) => (
          <TabsContent key={stage} value={stage} className="mt-4 space-y-3">
            {groups[stage].length === 0 && (
              <p className="py-8 text-center text-muted-foreground">{messages.emptyStage}</p>
            )}
            {groups[stage].map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                done={done.has(item.id)}
                onToggle={(v) => toggle(item.id, v)}
              />
            ))}
          </TabsContent>
        ))}
      </Tabs>

      <section className="mt-10 space-y-2">
        <h2 className="text-sm font-semibold">{labels.freeChecks}</h2>
        {FREE_CHECKS.map((c) => (
          <a
            key={c.url}
            href={c.url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-xl border p-3 text-sm"
          >
            <span>
              <span className="font-semibold">{c.name}</span>
              <span className="ml-2 text-muted-foreground">{c.what}</span>
            </span>
            <ExternalLink className="size-4 text-muted-foreground" />
          </a>
        ))}
      </section>

      <p className="mt-8 text-xs text-muted-foreground">{messages.disclaimer}</p>
      <Button variant="outline" className="mt-4 w-full" onClick={onStartOver}>
        {labels.startOver}
      </Button>
    </main>
  );
}
