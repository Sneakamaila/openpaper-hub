import React, { useState } from "react";
import { Eye, Layers, Sparkles } from "lucide-react";

interface EInkPreviewProps {
  simSrc: string;
  origSrc: string;
  orientation: "portrait" | "landscape";
  loading?: boolean;
  caption?: string;
}

export const EInkPreview: React.FC<EInkPreviewProps> = ({
  simSrc,
  origSrc,
  orientation,
  loading = false,
  caption,
}) => {
  const [mode, setMode] = useState<"sim" | "orig" | "split">("sim");
  const [splitPct, setSplitPct] = useState(50);

  const aspectClass = orientation === "landscape" ? "aspect-[4/3]" : "aspect-[3/4]";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-1">
          <button
            type="button"
            onClick={() => setMode("sim")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              mode === "sim"
                ? "bg-white text-stone-900 shadow-sm"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Spectra-6 Simulation
          </button>
          <button
            type="button"
            onClick={() => setMode("orig")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              mode === "orig"
                ? "bg-white text-stone-900 shadow-sm"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Original
          </button>
          <button
            type="button"
            onClick={() => setMode("split")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              mode === "split"
                ? "bg-white text-stone-900 shadow-sm"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Split-Vergleich
          </button>
        </div>

        {caption && <span className="text-xs text-stone-500">{caption}</span>}
      </div>

      <div className="paper-texture flex items-center justify-center rounded-2xl border border-stone-200 p-4 sm:p-6">
        <div
          className={`relative w-full ${
            orientation === "landscape" ? "max-w-[560px]" : "max-w-[400px]"
          } ${aspectClass} overflow-hidden rounded-lg border border-stone-300 bg-white shadow-md`}
        >
          {loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/75 backdrop-blur-sm">
              <div className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white shadow">
                Rendere Spectra-6 Vorschau…
              </div>
            </div>
          )}

          {mode === "sim" && (
            <img
              src={simSrc}
              alt="Spectra-6 E-Ink Simulation"
              className="h-full w-full object-contain"
            />
          )}

          {mode === "orig" && (
            <img
              src={origSrc}
              alt="Originalbild"
              className="h-full w-full object-contain"
            />
          )}

          {mode === "split" && (
            <>
              <img
                src={origSrc}
                alt="Originalbild"
                className="absolute inset-0 h-full w-full object-contain"
              />
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
              >
                <img
                  src={simSrc}
                  alt="Spectra-6 Simulation"
                  className="h-full w-full object-contain"
                />
              </div>
              <div
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-stone-900 shadow"
                style={{ left: `${splitPct}%` }}
              />
              <span className="pointer-events-none absolute left-2 top-2 rounded bg-stone-900/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                E-Ink
              </span>
              <span className="pointer-events-none absolute right-2 top-2 rounded bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-stone-900 ring-1 ring-stone-300">
                Original
              </span>
            </>
          )}
        </div>
      </div>

      {mode === "split" && (
        <div className="flex items-center gap-3 px-2">
          <span className="text-xs font-medium text-stone-500">E-Ink</span>
          <input
            type="range"
            min={5}
            max={95}
            value={splitPct}
            onChange={(e) => setSplitPct(Number(e.target.value))}
            aria-label="Split-Vergleich Position"
            className="w-full"
          />
          <span className="text-xs font-medium text-stone-500">Original</span>
        </div>
      )}
    </div>
  );
};
