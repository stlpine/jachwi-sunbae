import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { labels } from "@/copy";
import { highlightBox } from "@/lib/highlight";

// The page photo with the source sentence boxed, scrolled into view (SPEC 7.3: 출처
// 문장, 누르면 사진 위 위치를 표시).
export function SourceView({
  url,
  bbox,
  sentence,
  onClose,
}: {
  url: string;
  bbox: [number, number, number, number];
  sentence: string | null;
  onClose: () => void;
}) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const mark = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (size) mark.current?.scrollIntoView({ block: "center" });
  }, [size]);
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black" role="dialog" aria-modal="true">
      <header className="flex items-start gap-3 p-4 text-white">
        <p className="flex-1 text-sm leading-relaxed">{sentence}</p>
        <button type="button" onClick={onClose} aria-label={labels.close}>
          <X className="size-6" />
        </button>
      </header>
      <div className="flex-1 overflow-auto">
        <div className="relative mx-auto w-full max-w-3xl">
          <img
            src={url}
            alt=""
            className="block w-full"
            onLoad={(e) =>
              setSize({
                width: e.currentTarget.naturalWidth,
                height: e.currentTarget.naturalHeight,
              })
            }
          />
          {size && (
            <div
              ref={mark}
              className="absolute rounded-sm bg-yellow-300/30 ring-4 ring-yellow-400"
              style={highlightBox(bbox, size)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
