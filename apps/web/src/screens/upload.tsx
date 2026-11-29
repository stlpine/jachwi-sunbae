import { Camera, ImagePlus, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { labels, messages } from "@/copy";
import { filesToPages, MAX_PAGES, type Page } from "@/lib/pages";

export function UploadScreen({
  error,
  onSubmit,
}: {
  error: string | null;
  onSubmit: (pages: Page[]) => void;
}) {
  const [pages, setPages] = useState<Page[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    setNotice(null);
    try {
      const added = await filesToPages([...list]);
      const next = [...pages, ...added];
      if (next.length > MAX_PAGES) {
        for (const p of next.slice(MAX_PAGES)) URL.revokeObjectURL(p.url);
        setNotice(messages.tooManyPages);
      }
      setPages(next.slice(0, MAX_PAGES));
    } catch {
      setNotice(messages.errors.unreadable_file);
    } finally {
      setBusy(false);
    }
  };

  const remove = (id: string) => {
    const page = pages.find((p) => p.id === id);
    if (page) URL.revokeObjectURL(page.url);
    setPages(pages.filter((p) => p.id !== id));
  };

  const message = notice ?? error;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pt-12 pb-8">
      <header className="space-y-3">
        <p className="text-sm font-semibold text-primary">자취선배</p>
        <h1 className="text-2xl font-bold leading-snug">{messages.intro[0]}</h1>
        <p className="text-muted-foreground">{messages.intro[1]}</p>
      </header>

      <section className="mt-10 flex-1 space-y-4">
        <p className="text-sm text-muted-foreground">{messages.uploadHint}</p>
        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="outline"
            size="lg"
            disabled={busy}
            onClick={() => camera.current?.click()}
          >
            <Camera /> {labels.takePhoto}
          </Button>
          <Button
            variant="outline"
            size="lg"
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            <ImagePlus /> {labels.chooseFiles}
          </Button>
        </div>
        <input
          ref={camera}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => {
            void add(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={picker}
          type="file"
          accept="image/*,application/pdf"
          multiple
          hidden
          onChange={(e) => {
            void add(e.target.files);
            e.target.value = "";
          }}
        />

        {pages.length > 0 && (
          <ol className="grid grid-cols-3 gap-2">
            {pages.map((p, i) => (
              <li key={p.id} className="relative overflow-hidden rounded-lg border">
                <img
                  src={p.url}
                  alt={labels.page(i + 1)}
                  className="aspect-[3/4] w-full object-cover"
                />
                <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 text-xs text-white">
                  {labels.page(i + 1)}
                </span>
                <button
                  type="button"
                  onClick={() => remove(p.id)}
                  aria-label={labels.removePage}
                  className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ol>
        )}
        {message && (
          <p role="alert" className="rounded-lg bg-signal-red-bg p-3 text-sm text-signal-red">
            {message}
          </p>
        )}
      </section>

      <footer className="space-y-3">
        <p className="text-center text-xs text-muted-foreground">{messages.privacy}</p>
        <Button
          size="lg"
          className="h-14 w-full text-base"
          disabled={pages.length === 0 || busy}
          onClick={() => onSubmit(pages)}
        >
          {labels.analyze}
        </Button>
      </footer>
    </main>
  );
}
