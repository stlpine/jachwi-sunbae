import type { Defect, RoomPhoto, StoredAnalysis } from "@jachwi/shared";
import { Camera, Check, Copy, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { defectMessage, labels, messages, type RoomStep } from "@/copy";
import { addDefect, deleteDefect, deletePhoto, photoUrl, saveDone, uploadPhoto } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { shrinkPhoto } from "@/lib/pages";
import { checkedSteps, roomItemId, sourceFor, splitDefects, stepsFor } from "@/lib/room";
import { toIsoDate } from "@/lib/timeline";
import { cn } from "@/lib/utils";

// 입주 날 방 상태 점검 (SPEC 7.5, 7.6): one place per screen, so it works one-handed
// while unpacking, then a summary with the defect list to send the landlord.

// Object URLs for photos, fetched once per photo and released on leaving.
function usePhotoUrls(analysisId: string, photos: readonly RoomPhoto[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const requested = useRef(new Set<string>());
  useEffect(() => {
    for (const p of photos) {
      if (requested.current.has(p.id)) continue;
      requested.current.add(p.id);
      photoUrl(analysisId, p.id)
        .then((url) => setUrls((u) => ({ ...u, [p.id]: url })))
        .catch(() => requested.current.delete(p.id));
    }
  }, [analysisId, photos]);
  const urlsRef = useRef(urls);
  urlsRef.current = urls;
  useEffect(() => () => Object.values(urlsRef.current).forEach(URL.revokeObjectURL), []);
  const add = (id: string, url: string) => {
    requested.current.add(id);
    setUrls((u) => ({ ...u, [id]: url }));
  };
  return { urls, add };
}

function StepView({
  record,
  step,
  photos,
  defects,
  urls,
  onPhoto,
  onDeletePhoto,
  onToggleDefect,
  onOwnDefect,
  onDeleteDefect,
  busy,
  failed,
}: {
  record: StoredAnalysis;
  step: RoomStep;
  photos: RoomPhoto[];
  defects: Defect[];
  urls: Record<string, string>;
  onPhoto: (file: File) => void;
  onDeletePhoto: (photo: RoomPhoto) => void;
  onToggleDefect: (text: string, urgent: boolean) => void;
  onOwnDefect: (text: string) => void;
  onDeleteDefect: (defect: Defect) => void;
  busy: boolean;
  failed: boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [own, setOwn] = useState("");
  const source = sourceFor(record.analysis, step);
  const picked = (text: string) => defects.some((d) => d.text === text);
  const ownDefects = defects.filter((d) => !step.defects.some((c) => c.text === d.text));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          {step.zone}
          {step.fromTemplate && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
              {labels.fromContract}
            </span>
          )}
        </h1>
        {source && (
          <blockquote className="mt-2 border-l-2 pl-3 text-sm text-muted-foreground">
            {source}
          </blockquote>
        )}
      </div>

      <section>
        <p className="text-xs font-medium text-muted-foreground">{labels.what}</p>
        <p className="mt-1 font-semibold">{step.what}</p>
        <p className="mt-3 text-xs font-medium text-muted-foreground">{labels.how}</p>
        <p className="mt-1 leading-relaxed">{step.how}</p>
      </section>

      <section className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">{labels.photos}</p>
        <p className="text-sm text-muted-foreground">{messages.photoTip}</p>
        <div className="grid grid-cols-3 gap-2">
          {photos.map((p) => (
            <figure
              key={p.id}
              className="relative aspect-square overflow-hidden rounded-lg bg-muted"
            >
              {urls[p.id] && (
                <img src={urls[p.id]} alt={step.zone} className="size-full object-cover" />
              )}
              <figcaption className="absolute inset-x-0 bottom-0 bg-black/50 px-1 text-[10px] text-white">
                {new Date(p.takenAt).toLocaleTimeString("ko-KR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </figcaption>
              <button
                type="button"
                onClick={() => onDeletePhoto(p)}
                aria-label={labels.deletePhoto}
                className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white"
              >
                <X className="size-3" />
              </button>
            </figure>
          ))}
        </div>
        {/* capture opens the camera on phones, so the photo is taken now, not picked. */}
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onPhoto(file);
          }}
        />
        <Button
          variant="outline"
          className="h-12 w-full"
          disabled={busy}
          onClick={() => fileInput.current?.click()}
        >
          <Camera className="size-4" />
          {busy ? labels.uploading : labels.takePhoto}
        </Button>
        {failed && <p className="text-sm text-signal-red">{messages.photoFailed}</p>}
        <p className="text-xs text-muted-foreground">{messages.photoTime}</p>
      </section>

      {(step.defects.length > 0 || ownDefects.length > 0) && (
        <section className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">{labels.defects}</p>
          <div className="flex flex-wrap gap-2">
            {step.defects.map((c) => (
              <button
                key={c.text}
                type="button"
                onClick={() => onToggleDefect(c.text, c.urgent)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm",
                  picked(c.text) && "border-primary bg-primary/10 font-semibold text-primary",
                )}
              >
                {picked(c.text) && <Check className="mr-1 inline size-3.5" />}
                {c.text}
              </button>
            ))}
            {ownDefects.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onDeleteDefect(d)}
                className="rounded-full border border-primary bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary"
              >
                {d.text} <X className="ml-1 inline size-3.5" />
              </button>
            ))}
          </div>
        </section>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (own.trim()) onOwnDefect(own.trim());
          setOwn("");
        }}
      >
        <Input
          value={own}
          maxLength={100}
          onChange={(e) => setOwn(e.target.value)}
          placeholder={labels.ownDefect}
        />
        <Button type="submit" variant="outline" disabled={!own.trim()}>
          {labels.addDefect}
        </Button>
      </form>
    </div>
  );
}

function Summary({
  record,
  steps,
  checked,
  defects,
  photoCount,
  onClose,
}: {
  record: StoredAnalysis;
  steps: RoomStep[];
  checked: number;
  defects: Defect[];
  photoCount: number;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const { urgent, other } = splitDefects(steps, defects);
  const day = record.confirmed?.handoverDate ?? toIsoDate(new Date());
  const message = defectMessage({ date: formatDate(day), urgent, other, photoCount });
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold leading-snug">{messages.roomDone(checked)}</h1>
      {defects.length === 0 ? (
        <p className="text-muted-foreground">{messages.noDefects}</p>
      ) : (
        <>
          {(
            [
              [labels.urgentDefects, urgent],
              [labels.otherDefects, other],
            ] as const
          ).map(
            ([title, list]) =>
              list.length > 0 && (
                <section key={title}>
                  <h2 className="text-sm font-semibold">{title}</h2>
                  <ul className="mt-2 space-y-1">
                    {list.map((d) => (
                      <li key={d} className="rounded-lg bg-muted px-3 py-2 text-sm">
                        {d}
                      </li>
                    ))}
                  </ul>
                </section>
              ),
          )}
          <p className="text-sm text-muted-foreground">{messages.sendDefects}</p>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => void navigator.clipboard.writeText(message).then(() => setCopied(true))}
          >
            <Copy className="size-4" />
            {labels.copyDefects}
          </Button>
          {copied && <p className="text-sm text-signal-green">{messages.defectsCopied}</p>}
        </>
      )}
      <Button size="lg" className="h-14 w-full text-base" onClick={onClose}>
        {labels.backToChecklist}
      </Button>
    </div>
  );
}

export function RoomCheckScreen({
  record,
  onClose,
}: {
  record: StoredAnalysis;
  onClose: () => void;
}) {
  const steps = stepsFor(record.analysis);
  const [done, setDone] = useState(() => new Map(Object.entries(record.done)));
  const [photos, setPhotos] = useState(record.photos);
  const [defects, setDefects] = useState(record.defects);
  const [index, setIndex] = useState(() => {
    const next = steps.findIndex((s) => !record.done[roomItemId(s.id)]);
    return next === -1 ? 0 : next;
  });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { urls, add: addUrl } = usePhotoUrls(record.id, photos);
  const step = steps[index];

  const takePhoto = async (file: File) => {
    if (!step) return;
    setBusy(true);
    setFailed(false);
    try {
      const blob = await shrinkPhoto(file);
      const photo = await uploadPhoto(record.id, step.id, blob);
      addUrl(photo.id, URL.createObjectURL(blob));
      setPhotos((ps) => [...ps, photo]);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const removePhoto = (photo: RoomPhoto) =>
    void deletePhoto(record.id, photo.id).then(() =>
      setPhotos((ps) => ps.filter((p) => p.id !== photo.id)),
    );
  const pickDefect = (text: string, urgent: boolean) => {
    if (!step) return;
    const existing = defects.find((d) => d.stepId === step.id && d.text === text);
    if (existing) return removeDefect(existing);
    void addDefect(record.id, { stepId: step.id, text, urgent }).then((d) =>
      setDefects((ds) => [...ds, d]),
    );
  };
  const removeDefect = (defect: Defect) =>
    void deleteDefect(record.id, defect.id).then(() =>
      setDefects((ds) => ds.filter((d) => d.id !== defect.id)),
    );
  const next = () => {
    if (!step) return;
    const id = roomItemId(step.id);
    setDone((d) => new Map(d).set(id, new Date().toISOString()));
    void saveDone(record.id, id, true).catch(() => undefined);
    setIndex(index + 1);
    window.scrollTo(0, 0);
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pt-6 pb-6">
      <header className="mb-6">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{labels.roomCheck}</span>
          <button type="button" onClick={onClose} aria-label={labels.backToChecklist}>
            <X className="size-5" />
          </button>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${(Math.min(index, steps.length) / steps.length) * 100}%` }}
          />
        </div>
        {step && (
          <p className="mt-2 text-xs text-muted-foreground">
            {index + 1} / {steps.length}
          </p>
        )}
      </header>

      <div className="flex-1">
        {step ? (
          <StepView
            record={record}
            step={step}
            photos={photos.filter((p) => p.stepId === step.id)}
            defects={defects.filter((d) => d.stepId === step.id)}
            urls={urls}
            onPhoto={(f) => void takePhoto(f)}
            onDeletePhoto={removePhoto}
            onToggleDefect={pickDefect}
            onOwnDefect={(text) => pickDefect(text, false)}
            onDeleteDefect={removeDefect}
            busy={busy}
            failed={failed}
          />
        ) : (
          <Summary
            record={record}
            steps={steps}
            checked={checkedSteps(steps, done)}
            defects={defects}
            photoCount={photos.length}
            onClose={onClose}
          />
        )}
      </div>

      {step && (
        <footer className="sticky bottom-0 mt-8 grid grid-cols-3 gap-2 bg-background pt-2">
          <Button
            variant="outline"
            className="h-14"
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
          >
            {labels.prev}
          </Button>
          <Button className="col-span-2 h-14 text-base" onClick={next}>
            {index === steps.length - 1 ? labels.finish : labels.next}
          </Button>
        </footer>
      )}
    </main>
  );
}
