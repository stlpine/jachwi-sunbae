import type { Signal } from "@jachwi/shared";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardAction as CardCorner,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { labels, messages, SIGNAL_LABELS } from "@/copy";
import { cn } from "@/lib/utils";

const SIGNAL_STYLES: Record<Exclude<Signal, "green">, string> = {
  yellow: "bg-signal-yellow-bg text-signal-yellow",
  red: "bg-signal-red-bg text-signal-red",
};

export function SignalBadge({ signal }: { signal: Exclude<Signal, "green"> }) {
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

// One sentence the card comes from, with its own reason. 기본 항목 have a reason only.
export type CardReason = {
  why: string;
  sourceClause?: string | null;
  page?: number | null;
  // Set when this sentence can be boxed on its page photo.
  onShowSource?: () => void;
};

// A contract item, or a 기본 항목 (no signal, no source clause, maybe a link out).
export type CardItem = {
  task: string;
  reasons: CardReason[];
  basis: string[];
  signal?: Signal;
  needsReview?: boolean;
  link?: { name: string; url: string };
};

export type CardAction = { label: string; onClick: () => void };

function Reason({ reason }: { reason: CardReason }) {
  return (
    <div className="space-y-2 py-3 first:pt-0 last:pb-0">
      <p className="text-sm leading-relaxed">{reason.why}</p>
      {reason.sourceClause && (
        <div className="rounded-xl bg-muted p-3 text-sm">
          <p className="text-xs font-medium text-muted-foreground">
            {labels.source}
            {reason.page && ` · ${labels.page(reason.page)}`}
          </p>
          <p className="mt-1 text-muted-foreground">{reason.sourceClause}</p>
          {reason.onShowSource && (
            <button
              type="button"
              onClick={reason.onShowSource}
              className="mt-2 text-xs font-medium text-primary"
            >
              {labels.showOnPhoto}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function ItemCard({
  item,
  done,
  onToggle,
  action,
}: {
  item: CardItem;
  action?: CardAction;
  done: boolean;
  onToggle: (done: boolean) => void;
}) {
  return (
    <Card
      className={cn(
        "gap-4 rounded-2xl transition-opacity [--card-spacing:--spacing(5)]",
        done && "opacity-50",
      )}
    >
      <CardHeader className="gap-2">
        {item.signal && item.signal !== "green" && (
          <div>
            <SignalBadge signal={item.signal} />
          </div>
        )}
        <CardTitle className="text-base font-semibold">{item.task}</CardTitle>
        <CardCorner>
          <Checkbox
            checked={done}
            onCheckedChange={(v) => onToggle(v === true)}
            aria-label={labels.done}
            className="size-6 border-foreground/25"
          />
        </CardCorner>
        {item.needsReview && <p className="text-sm text-signal-yellow">{messages.needsReview}</p>}
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{labels.why}</p>
          <div className="mt-1 divide-y">
            {item.reasons.map((r) => (
              <Reason key={r.sourceClause ?? r.why} reason={r} />
            ))}
          </div>
        </div>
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
          <Button className="h-11 w-full" onClick={action.onClick}>
            {action.label}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
