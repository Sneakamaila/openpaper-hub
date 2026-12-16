import React from "react";
import type { DeviceDto } from "@openpaper/shared";

interface FrameMockupProps {
  device: DeviceDto;
  cacheBust?: string | number;
  size?: "hero" | "card";
  mode?: "sim" | "orig";
  className?: string;
}

export const FrameMockup: React.FC<FrameMockupProps> = ({
  device,
  cacheBust,
  size = "card",
  mode = "sim",
  className = "",
}) => {
  const isLandscape = device.renderCache?.orientation
    ? device.renderCache.orientation === "landscape"
    : device.orientationMode === "landscape" ||
      (device.orientationMode === "auto" &&
        (device.lastOrientation === 1 || device.lastOrientation === 3));

  const aspectClass =
    device.model === "epd7"
      ? isLandscape
        ? "aspect-[800/480]"
        : "aspect-[480/800]"
      : isLandscape
        ? "aspect-[4/3]"
        : "aspect-[3/4]";

  const maxWClass =
    size === "hero"
      ? isLandscape
        ? "max-w-[380px]"
        : "max-w-[310px]"
      : isLandscape
        ? "max-w-[240px]"
        : "max-w-[205px]";

  const endpoint = mode === "orig" ? "orig.png" : "sim.png";
  const src = `/api/devices/${device.id}/preview/${endpoint}?t=${encodeURIComponent(
    String(cacheBust ?? device.renderCache?.etag ?? "init")
  )}`;

  const dimsLabel = device.renderCache
    ? `${device.renderCache.logicalWidth}×${device.renderCache.logicalHeight} px`
    : device.model === "epd13"
      ? isLandscape
        ? "1600×1200 px"
        : "1200×1600 px"
      : isLandscape
        ? "800×480 px"
        : "480×800 px";

  return (
    <div className={`flex flex-col items-center justify-center gap-3 ${className}`}>
      <div
        className={`relative w-full ${maxWClass} ${aspectClass} rounded-[18px] bg-gradient-to-br from-[#e2c9a6] via-[#c7a77b] to-[#9f7e52] p-[11px] shadow-[0_28px_60px_-18px_rgba(0,0,0,0.65)] ring-1 ring-black/25 dark:ring-white/15`}
      >
        {/* Subtle top rim highlight on wood bevel */}
        <div className="pointer-events-none absolute inset-[1px] rounded-[17px] ring-1 ring-inset ring-white/30" />

        {/* Beveled Warm Gallery Passepartout Mat */}
        <div className="h-full w-full rounded-[9px] bg-[#f4f1ea] p-[10px] shadow-[inset_0_2px_6px_rgba(0,0,0,0.22)] ring-1 ring-black/10">
          {/* Recessed Spectra-6 Panel */}
          <div className="relative h-full w-full overflow-hidden rounded-[2px] bg-white shadow-[inset_0_1px_3px_rgba(0,0,0,0.18)] ring-1 ring-stone-400/50">
            <img
              src={src}
              alt={`${device.name} Vorschau`}
              className="h-full w-full object-contain"
              loading="lazy"
            />
          </div>
        </div>
      </div>

      {/* Architectural Museum Plaque underneath (never overlapping the frame) */}
      <div className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-stone-200/90 bg-white/80 px-3 py-1 text-[11px] font-medium text-stone-600 shadow-sm dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-400">
        <span className="font-semibold text-stone-800 dark:text-zinc-200">
          {device.model === "epd13" ? '13,3" Spectra 6' : '7,3" Spectra 6'}
        </span>
        <span aria-hidden="true">·</span>
        <span>{isLandscape ? "Querformat" : "Hochformat"}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">{dimsLabel}</span>
      </div>
    </div>
  );
};
