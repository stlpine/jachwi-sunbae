import type { AnalysisItem, Stage, StoredAnalysis } from "@jachwi/shared";
import { ExternalLink, Link as LinkIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { type CardAction, ItemCard } from "@/components/item-card";
import { SourceView } from "@/components/source-view";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { DEVICE_TOKEN, saveDone } from "@/lib/api";
import { recordLink } from "@/lib/device";
import { byStage, formatDate, STAGES } from "@/lib/format";
import { canShowSource } from "@/lib/highlight";
import { mergeByTask } from "@/lib/merge";
import { loadPages } from "@/lib/page-store";
import { checkedSteps, stepsFor } from "@/lib/room";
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
const INSPECT = "basic-inspect"; // SPEC 7.4: 잔금 내기 전 방 상태 점검 (7.5)

// Item id -> when it was checked off (server time), so "the day after 전입신고" works.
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
  actions,
}: {
  moment: Moment;
  items: BasicItem[];
  isToday: boolean;
  done: Done;
  onToggle: (id: string, value: boolean) => void;
  actions: Record<string, CardAction>;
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
          item={{ ...item, reasons: [{ why: item.why }] }}
          done={done.has(item.id)}
          onToggle={(v) => onToggle(item.id, v)}
          action={actions[item.id]}
        />
      ))}
    </div>
  );
}

// Object URLs for this analysis's page photos, if this device still has them.
function usePageUrls(analysisId: string): string[] {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    let made: string[] = [];
    let live = true;
    void loadPages(analysisId).then((pages) => {
      if (!live || !pages) return;
      made = pages.map((p) => URL.createObjectURL(p));
      setUrls(made);
    });
    return () => {
      live = false;
      made.forEach(URL.revokeObjectURL);
    };
  }, [analysisId]);
  return urls;
}

function RecordLink() {
  const link = recordLink(location.origin, DEVICE_TOKEN);
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => setState("copied"),
      () => setState("failed"),
    );
  return (
    <section className="mt-10 space-y-2">
      <h2 className="text-sm font-semibold">{labels.myRecord}</h2>
      <p className="text-sm text-muted-foreground">{messages.linkNote}</p>
      <Button variant="outline" className="w-full" onClick={() => void copy()}>
        <LinkIcon className="size-4" />
        {labels.copyLink}
      </Button>
      {state === "copied" && <p className="text-sm text-signal-green">{messages.linkCopied}</p>}
      {/* Clipboard access can be refused; then the link is shown to copy by hand. */}
      {state === "failed" && (
        <input
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          className="w-full rounded-lg border p-2 text-xs"
        />
      )}
    </section>
  );
}

export function ChecklistScreen({
  record,
  dates,
  onStartOver,
  onRoomCheck,
}: {
  record: StoredAnalysis;
  dates: Dates;
  onStartOver: () => void;
  onRoomCheck: () => void;
}) {
  const { analysis } = record;
  const [done, setDone] = useState<Done>(() => new Map(Object.entries(record.done)));
  const [saveFailed, setSaveFailed] = useState(false);
  const pageUrls = usePageUrls(record.id);
  const [source, setSource] = useState<AnalysisItem | null>(null);
  const today = toIsoDate(new Date());
  const phase = phaseOn(today, dates);
  const todayMoments = new Set(phaseMoments(phase));
  const [tab, setTab] = useState<Stage>(() => phaseStage(phase));

  const groups = byStage(analysis.items);
  const cards = (stage: Stage) => mergeByTask(groups[stage]);
  const basic = BASIC_ITEMS.filter(
    (b) => !b.coveredBy || !analysis.items.some((i) => i.id.endsWith(`:${b.coveredBy}`)),
  );
  const reportedAt = done.get(MOVE_IN_REPORT);
  const roomSteps = stepsFor(analysis);
  const roomChecked = checkedSteps(roomSteps, done);
  const roomAction: CardAction = {
    label: roomChecked > 0 ? labels.continueRoomCheck : labels.startRoomCheck,
    onClick: onRoomCheck,
  };
  const { changed, added } = analysis.differences;

  // Shown at once, then saved; a failed save puts the checkbox back.
  const toggle = (id: string, value: boolean) => {
    const before = done.get(id);
    const update = (doneAt: string | null | undefined) =>
      setDone((current) => {
        const next = new Map(current);
        if (doneAt) next.set(id, doneAt);
        else next.delete(id);
        return next;
      });
    update(value ? new Date().toISOString() : null);
    setSaveFailed(false);
    saveDone(record.id, id, value)
      .then(update)
      .catch(() => {
        update(before);
        setSaveFailed(true);
      });
  };
  // A merged card is done when all of its items are, and checks them all at once.
  const toggleAll = (ids: string[], value: boolean) => {
    for (const id of ids) if (done.has(id) !== value) toggle(id, value);
  };
  const countFor = (stage: Stage) =>
    cards(stage).length + basic.filter((b) => MOMENT_STAGE[b.moment] === stage).length;

  return (
    <main className="mx-auto min-h-dvh max-w-md px-5 pt-10 pb-12">
      <h1 className="text-2xl font-bold">{labels.checklistTitle}</h1>
      <p className="mt-2 text-muted-foreground">
        {analysis.standardBased ? messages.standardDiff(changed + added) : messages.nonStandard}
      </p>
      {analysis.sample && (
        <p className="mt-3 rounded-xl bg-signal-yellow-bg p-3 text-sm text-signal-yellow">
          {messages.sampleResult}
        </p>
      )}

      <Card className="mt-6 rounded-2xl bg-muted ring-0 [--card-spacing:--spacing(5)]">
        <CardContent>
          <p className="text-sm text-muted-foreground">{labels.todayTitle}</p>
          <p className="mt-1 font-semibold leading-snug">
            {messages.today(phase) ?? messages.noDates}
          </p>
          {reportedAt && daysBetween(toIsoDate(new Date(reportedAt)), today) > 0 && (
            <p className="mt-2 text-sm font-semibold text-signal-green">{messages.protectedNow}</p>
          )}
        </CardContent>
      </Card>

      {saveFailed && <p className="mt-4 text-sm text-signal-red">{messages.saveFailed}</p>}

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
              {stage === "move_in_day" && (
                <Card className="rounded-2xl ring-2 ring-primary/30 [--card-spacing:--spacing(5)]">
                  <CardContent>
                    <div className="flex items-baseline justify-between">
                      <h2 className="font-semibold">{labels.roomCheck}</h2>
                      <span className="text-sm text-muted-foreground">
                        {labels.roomProgress(roomChecked, roomSteps.length)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{messages.roomCardIntro}</p>
                    <Button className="mt-4 h-12 w-full" onClick={onRoomCheck}>
                      {roomAction.label}
                    </Button>
                  </CardContent>
                </Card>
              )}
              {countFor(stage) === 0 && (
                <p className="py-8 text-center text-muted-foreground">{messages.emptyStage}</p>
              )}
              {hasBasic && cards(stage).length > 0 && (
                <h2 className="pt-2 font-semibold">{labels.contractItems}</h2>
              )}
              {cards(stage).map((card) => (
                <ItemCard
                  key={card.ids.join(" ")}
                  item={{
                    ...card,
                    reasons: card.items.map((item) => ({
                      why: item.why,
                      sourceClause: item.sourceClause,
                      page: item.page,
                      onShowSource: canShowSource(item, analysis.sample, pageUrls.length)
                        ? () => setSource(item)
                        : undefined,
                    })),
                  }}
                  done={card.ids.every((id) => done.has(id))}
                  onToggle={(v) => toggleAll(card.ids, v)}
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
                          actions={{ [INSPECT]: roomAction }}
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

      <RecordLink />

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

      {source?.bbox && source.page && pageUrls[source.page - 1] && (
        <SourceView
          url={pageUrls[source.page - 1] as string}
          bbox={source.bbox}
          sentence={source.sourceClause}
          onClose={() => setSource(null)}
        />
      )}

      <p className="mt-8 text-xs text-muted-foreground">{messages.disclaimer}</p>
      <Button variant="outline" className="mt-4 h-12 w-full" onClick={onStartOver}>
        {labels.startOver}
      </Button>
    </main>
  );
}
