import React from "react";
import type { DeviceDto } from "@openpaper/shared";

interface FrameMockupProps {
  device: DeviceDto;
  cacheBust?: string | number;
  className?: string;
}

export const FrameMockup: React.FC<FrameMockupProps> = ({
  device,
  cacheBust,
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

  const src = `/api/devices/${device.id}/preview/sim.png?t=${encodeURIComponent(
    String(cacheBust ?? device.renderCache?.etag ?? "init")
  )}`;

  return (
    <div className={`flex items-center justify-center ${className}`}>
      <div
        className={`relative w-full max-w-[260px] ${aspectClass} rounded-xl bg-gradient-to-br from-[#d9c1a3] via-[#c7aa84] to-[#b19067] p-3 shadow-lg ring-1 ring-black/15`}
      >
        <div className="h-full w-full rounded bg-[#f4f1ea] p-2 shadow-inner ring-1 ring-black/10">
          <div className="relative h-full w-full overflow-hidden rounded-[2px] bg-white ring-1 ring-stone-300">
            <img
              src={src}
              alt={`${device.name} Vorschau`}
              className="h-full w-full object-contain"
              loading="lazy"
            />
          </div>
        </div>
        <div className="mt-1 flex items-center justify-between px-1 text-[10px] font-medium text-stone-800/75">
          <span>{device.model === "epd13" ? '13,3" Spectra 6' : '7,3" Spectra 6'}</span>
          <span>{isLandscape ? "Querformat" : "Hochformat"}</span>
        </div>
      </div>
    </div>
  );
};
