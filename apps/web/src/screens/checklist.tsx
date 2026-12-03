import type { Analysis, Stage } from "@jachwi/shared";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { ItemCard } from "@/components/item-card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  BASIC_ITEMS,
  type BasicItem,
  FREE_CHECKS,
  labels,
  MOMENT_LABELS,
  messages,
  STAGE_LABELS,
} from "@/copy";
import { byStage, formatDate, STAGES } from "@/lib/format";
import {
  type Dates,
  daysBetween,
  MOMENT_STAGE,
  MOMENTS,
  type Moment,
  phaseMoments,
  phaseOn,
  phaseStage,
  toIsoDate,
} from "@/lib/timeline";

const MOVE_IN_REPORT = "basic-move-in-report";

// Item id -> the day it was checked off, so "the day after 전입신고" can be told apart.
type Done = Map<string, string>;

function stageDate(stage: Stage, dates: Dates): string | null {
  if (stage === "balance_day") return dates.balanceDate ?? dates.handoverDate;
  if (stage === "move_in_day") return dates.handoverDate ?? dates.balanceDate;
  return null;
}

function TimelineGroup({
  moment,
  items,
  isToday,
  done,
  onToggle,
}: {
  moment: Moment;
  items: BasicItem[];
  isToday: boolean;
  done: Done;
  onToggle: (id: string, value: boolean) => void;
}) {
  return (
    <div className="space-y-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
        {MOMENT_LABELS[moment]}
        {isToday && (
          <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
            {labels.todayTag}
          </span>
        )}
      </h3>
      {items.map((item) => (
        <ItemCard
          key={item.id}
          item={item}
          done={done.has(item.id)}
          onToggle={(v) => onToggle(item.id, v)}
        />
      ))}
    </div>
  );
}

export function ChecklistScreen({
  analysis,
  dates,
  onStartOver,
}: {
  analysis: Analysis;
  dates: Dates;
  onStartOver: () => void;
}) {
  // Not saved yet: results live only as long as the page (storage comes later).
  const [done, setDone] = useState<Done>(new Map());
  const today = toIsoDate(new Date());
  const phase = phaseOn(today, dates);
  const todayMoments = new Set(phaseMoments(phase));
  const [tab, setTab] = useState<Stage>(() => phaseStage(phase));

  const groups = byStage(analysis.items);
  const basic = BASIC_ITEMS.filter(
    (b) => !b.coveredBy || !analysis.items.some((i) => i.id.endsWith(`:${b.coveredBy}`)),
  );
  const reportedOn = done.get(MOVE_IN_REPORT);
  const { changed, added } = analysis.differences;

  const toggle = (id: string, value: boolean) => {
    const next = new Map(done);
    if (value) next.set(id, today);
    else next.delete(id);
    setDone(next);
  };
  const countFor = (stage: Stage) =>
    groups[stage].length + basic.filter((b) => MOMENT_STAGE[b.moment] === stage).length;

  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 pt-10 pb-12">
      <h1 className="text-2xl font-bold">{labels.checklistTitle}</h1>
      <p className="mt-2 text-muted-foreground">
        {analysis.standardBased ? messages.standardDiff(changed + added) : messages.nonStandard}
      </p>

      <section className="mt-6 rounded-2xl bg-muted p-4">
        <p className="text-sm text-muted-foreground">{labels.todayTitle}</p>
        <p className="mt-1 font-semibold leading-snug">
          {messages.today(phase) ?? messages.noDates}
        </p>
        {reportedOn && daysBetween(reportedOn, today) > 0 && (
          <p className="mt-2 text-sm font-semibold text-signal-green">{messages.protectedNow}</p>
        )}
      </section>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Stage)} className="mt-6">
        <TabsList className="grid w-full grid-cols-3">
          {STAGES.map((stage) => (
            <TabsTrigger key={stage} value={stage}>
              {STAGE_LABELS[stage]} {countFor(stage) > 0 && `(${countFor(stage)})`}
            </TabsTrigger>
          ))}
        </TabsList>
        {STAGES.map((stage) => {
          const date = stageDate(stage, dates);
          const moments = MOMENTS.filter((m) => MOMENT_STAGE[m] === stage);
          const hasBasic = basic.some((b) => MOMENT_STAGE[b.moment] === stage);
          return (
            <TabsContent key={stage} value={stage} className="mt-4 space-y-3">
              {date && (
                <p className="text-sm text-muted-foreground">
                  {formatDate(date)} · {labels.dDay(daysBetween(today, date))}
                </p>
              )}
              {countFor(stage) === 0 && (
                <p className="py-8 text-center text-muted-foreground">{messages.emptyStage}</p>
              )}
              {hasBasic && groups[stage].length > 0 && (
                <h2 className="pt-2 font-semibold">{labels.contractItems}</h2>
              )}
              {groups[stage].map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  done={done.has(item.id)}
                  onToggle={(v) => toggle(item.id, v)}
                />
              ))}
              {hasBasic && (
                <section className="space-y-5 pt-4">
                  <h2 className="font-semibold">{labels.basicItems}</h2>
                  {moments.map((m) => {
                    const items = basic.filter((b) => b.moment === m);
                    return (
                      items.length > 0 && (
                        <TimelineGroup
                          key={m}
                          moment={m}
                          items={items}
                          isToday={todayMoments.has(m)}
                          done={done}
                          onToggle={toggle}
                        />
                      )
                    );
                  })}
                </section>
              )}
            </TabsContent>
          );
        })}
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
