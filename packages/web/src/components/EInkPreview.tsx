import React, { useState } from "react";
import { Eye, Layers, Sparkles } from "lucide-react";
import { useI18n } from "../i18n";

interface EInkPreviewProps {
  simSrc: string;
  origSrc: string;
  orientation: "portrait" | "landscape";
  logicalWidth?: number;
  logicalHeight?: number;
  loading?: boolean;
  caption?: string;
}

export const EInkPreview: React.FC<EInkPreviewProps> = ({
  simSrc,
  origSrc,
  orientation,
  logicalWidth,
  logicalHeight,
  loading = false,
  caption,
}) => {
  const { tr } = useI18n();
  const [mode, setMode] = useState<"sim" | "orig" | "split">("sim");
  const [splitPct, setSplitPct] = useState(50);

  const aspectClass =
    logicalWidth && logicalHeight
      ? ""
      : orientation === "landscape"
        ? "aspect-[4/3]"
        : "aspect-[3/4]";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-stone-200 bg-stone-100 p-1 dark:border-white/[0.08] dark:bg-white/[0.04]">
          <button
            type="button"
            onClick={() => setMode("sim")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mode === "sim"
                ? "bg-white text-stone-950 shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                : "text-stone-600 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-white"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Spectra-6
          </button>
          <button
            type="button"
            onClick={() => setMode("orig")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mode === "orig"
                ? "bg-white text-stone-950 shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                : "text-stone-600 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-white"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Original
          </button>
          <button
            type="button"
            onClick={() => setMode("split")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mode === "split"
                ? "bg-white text-stone-950 shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                : "text-stone-600 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-white"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            {tr("Vergleich", "Compare")}
          </button>
        </div>

        {caption && (
          <span className="font-mono text-xs tabular-nums text-stone-500 dark:text-zinc-400">
            {caption}
          </span>
        )}
      </div>

      <div className="gallery-stage flex items-center justify-center rounded-2xl border border-stone-200/80 p-5 sm:p-7 dark:border-white/[0.08]">
        <div
          style={
            logicalWidth && logicalHeight
              ? { aspectRatio: `${logicalWidth} / ${logicalHeight}` }
              : undefined
          }
          className={`relative w-full ${
            orientation === "landscape" ? "max-w-[560px]" : "max-w-[380px]"
          } ${aspectClass} overflow-hidden rounded-lg border border-stone-300 bg-white shadow-2xl dark:border-white/15`}
        >
          {loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 backdrop-blur-sm">
              <div className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white ring-1 ring-white/15 shadow-xl">
                {tr("Aktualisiere Vorschau…", "Updating preview…")}
              </div>
            </div>
          )}

          {mode === "sim" && (
            <img
              src={simSrc}
              alt={tr("Spectra-6 E-Ink Simulation", "Spectra-6 E-Ink Simulation")}
              className="h-full w-full object-contain"
            />
          )}

          {mode === "orig" && (
            <img
              src={origSrc}
              alt={tr("Originalbild", "Original image")}
              className="h-full w-full object-contain"
            />
          )}

          {mode === "split" && (
            <>
              <img
                src={origSrc}
                alt={tr("Originalbild", "Original image")}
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
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
                style={{ left: `${splitPct}%` }}
              />
              <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/80 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
                E-Ink
              </span>
              <span className="pointer-events-none absolute right-2 top-2 rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-stone-900 ring-1 ring-stone-300">
                Original
              </span>
            </>
          )}
        </div>
      </div>

      {mode === "split" && (
        <div className="flex items-center gap-3 px-2">
          <span className="text-xs font-semibold text-stone-500 dark:text-zinc-400">E-Ink</span>
          <input
            type="range"
            min={5}
            max={95}
            value={splitPct}
            onChange={(e) => setSplitPct(Number(e.target.value))}
            aria-label={tr("Split-Vergleich Position", "Split compare position")}
            className="w-full"
          />
          <span className="text-xs font-semibold text-stone-500 dark:text-zinc-400">Original</span>
        </div>
      )}
    </div>
  );
};
