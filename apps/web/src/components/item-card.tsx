import type { Signal } from "@jachwi/shared";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { labels, messages, SIGNAL_LABELS } from "@/copy";
import { cn } from "@/lib/utils";

const SIGNAL_STYLES: Record<Signal, string> = {
  green: "bg-signal-green-bg text-signal-green",
  yellow: "bg-signal-yellow-bg text-signal-yellow",
  red: "bg-signal-red-bg text-signal-red",
};

export function SignalBadge({ signal }: { signal: Signal }) {
  return (
    <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", SIGNAL_STYLES[signal])}>
      {SIGNAL_LABELS[signal]}
    </span>
  );
}

type Basis = { id: string; title: string; text: string };

// The law text lives in a separate chunk, loaded the first time someone opens 근거.
function BasisList({ ids }: { ids: string[] }) {
  const [basis, setBasis] = useState<Basis[] | null>(null);
  const load = async () => {
    if (basis) return;
    const { describeBasis } = await import("@jachwi/shared/reference");
    setBasis(
      ids.flatMap((id) => {
        const b = describeBasis(id);
        return b ? [{ id, ...b }] : [];
      }),
    );
  };
  return (
    <details className="group" onToggle={(e) => e.currentTarget.open && void load()}>
      <summary className="cursor-pointer text-sm font-medium text-primary">{labels.basis}</summary>
      <div className="mt-2 space-y-3">
        {basis?.map((b) => (
          <div key={b.id} className="rounded-lg bg-muted p-3 text-sm">
            <p className="font-semibold">{b.title}</p>
            {/* The standard form writes 상․하수도 with U+2024, which fonts draw as a period. */}
            <p className="mt-1 whitespace-pre-line text-muted-foreground">
              {b.text.replaceAll("\u2024", "·")}
            </p>
          </div>
        ))}
      </div>
    </details>
  );
}

// A contract item, or a 기본 항목 (no signal, no source clause, maybe a link out).
export type CardItem = {
  task: string;
  why: string;
  basis: string[];
  signal?: Signal;
  sourceClause?: string | null;
  page?: number | null;
  needsReview?: boolean;
  link?: { name: string; url: string };
};

export type CardAction = { label: string; onClick: () => void };

export function ItemCard({
  item,
  done,
  onToggle,
  action,
  onShowSource,
}: {
  item: CardItem;
  action?: CardAction;
  // Set when this sentence can be boxed on its page photo.
  onShowSource?: () => void;
  done: boolean;
  onToggle: (done: boolean) => void;
}) {
  return (
    <article className={cn("rounded-2xl border p-4 transition-opacity", done && "opacity-50")}>
      <div className="flex items-start gap-3">
        <Checkbox
          checked={done}
          onCheckedChange={(v) => onToggle(v === true)}
          aria-label={labels.done}
          className="mt-1 size-5"
        />
        <div className="min-w-0 flex-1 space-y-3">
          {item.signal && <SignalBadge signal={item.signal} />}
          <p className="text-base font-semibold leading-snug">{item.task}</p>
          {item.needsReview && <p className="text-sm text-signal-yellow">{messages.needsReview}</p>}
          <div>
            <p className="text-xs font-medium text-muted-foreground">{labels.why}</p>
            <p className="mt-1 text-sm leading-relaxed">{item.why}</p>
          </div>
          {item.sourceClause && (
            <blockquote className="border-l-2 pl-3 text-sm text-muted-foreground">
              <p className="text-xs font-medium">
                {labels.source}
                {item.page && ` · ${labels.page(item.page)}`}
              </p>
              <p className="mt-1">{item.sourceClause}</p>
              {onShowSource && (
                <button
                  type="button"
                  onClick={onShowSource}
                  className="mt-1 text-xs font-medium text-primary"
                >
                  {labels.showOnPhoto}
                </button>
              )}
            </blockquote>
          )}
          {item.link && (
            <a
              href={item.link.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary"
            >
              {item.link.name}
              <ExternalLink className="size-3.5" />
            </a>
          )}
          {item.basis.length > 0 && <BasisList ids={item.basis} />}
          {action && (
            <Button size="sm" onClick={action.onClick}>
              {action.label}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
