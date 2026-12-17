import React, { useEffect, useState } from "react";
import {
  DISPLAY_PROFILES,
  FRAME_COLOR_CATALOG,
  resolveFrameColorForModel,
  type DeviceDto,
  type DisplayModel,
  type FrameColorId,
} from "@openpaper/shared";
import { useI18n } from "../i18n";

interface FrameMockupProps {
  device: DeviceDto;
  cacheBust?: string | number;
  hasModules?: boolean;
  size?: "hero" | "card";
  mode?: "sim" | "orig";
  frameColorOverride?: FrameColorId;
  modelOverride?: DisplayModel;
  orientationOverride?: "portrait" | "landscape";
  className?: string;
}

export const FrameMockup: React.FC<FrameMockupProps> = ({
  device,
  cacheBust,
  hasModules = true,
  size = "card",
  mode = "sim",
  frameColorOverride,
  modelOverride,
  orientationOverride,
  className = "",
}) => {
  const { lang, tr } = useI18n();
  const effectiveModel = modelOverride ?? device.model;
  const profile = DISPLAY_PROFILES[effectiveModel];

  const isLandscape = orientationOverride
    ? orientationOverride === "landscape"
    : device.renderCache?.orientation
      ? device.renderCache.orientation === "landscape"
      : device.orientationMode === "landscape" ||
        (device.orientationMode === "auto" &&
          (device.lastOrientation === 1 || device.lastOrientation === 3));

  // Outer physical frame dimensions (paperlesspaper OpenPaper L: 320x400mm, OpenPaper 7: 200x260mm)
  const outerRatioW = isLandscape ? profile.outerHeightMm : profile.outerWidthMm;
  const outerRatioH = isLandscape ? profile.outerWidthMm : profile.outerHeightMm;

  const maxWClass =
    size === "hero"
      ? isLandscape
        ? "max-w-[400px]"
        : effectiveModel === "epd7"
          ? "max-w-[275px]"
          : "max-w-[320px]"
      : isLandscape
        ? "max-w-[235px]"
        : effectiveModel === "epd7"
          ? "max-w-[180px]"
          : "max-w-[205px]";

  const colorId = resolveFrameColorForModel(
    effectiveModel,
    frameColorOverride ?? device.frameColor
  );
  const colorSpec = FRAME_COLOR_CATALOG.find((c) => c.id === colorId) ?? FRAME_COLOR_CATALOG[0]!;
  const colorLabel =
    effectiveModel === "epd7" && colorSpec.epd7Label
      ? colorSpec.epd7Label[lang]
      : colorSpec.label[lang];

  const endpoint = mode === "orig" ? "orig.png" : "sim.png";
  const src = `/api/devices/${device.id}/preview/${endpoint}?t=${encodeURIComponent(
    String(cacheBust ?? device.renderCache?.etag ?? "init")
  )}`;

  const [imgError, setImgError] = useState(false);
  useEffect(() => {
    setImgError(false);
  }, [src]);

  const showStandby = !device.renderCache || imgError;

  const cacheMatchesSelection =
    Boolean(device.renderCache) &&
    effectiveModel === device.model &&
    device.renderCache?.orientation === (isLandscape ? "landscape" : "portrait");

  const dimsLabel =
    cacheMatchesSelection && device.renderCache
      ? `${device.renderCache.logicalWidth}×${device.renderCache.logicalHeight} px`
      : effectiveModel === "epd13"
        ? isLandscape
          ? "1600×1200 px"
          : "1200×1600 px"
        : isLandscape
          ? "800×480 px"
          : "480×800 px";

  // Authentic bezel & passepartout proportions measured from real paperlesspaper hardware:
  // OpenPaper L: 320x400mm outer, 200x268mm visible panel (~70% cutout with exact 3:4 / 4:3 screen aspect)
  // OpenPaper 7: 200x260mm outer, 95x159mm visible panel (~54% cutout with exact 3:5 / 5:3 screen aspect)
  const bezelPadPx = size === "hero" ? (effectiveModel === "epd7" ? 14 : 17) : 10;
  const screenRatioW =
    effectiveModel === "epd13" ? (isLandscape ? 1600 : 1200) : isLandscape ? 800 : 480;
  const screenRatioH =
    effectiveModel === "epd13" ? (isLandscape ? 1200 : 1600) : isLandscape ? 480 : 800;
  const screenExtentPct = effectiveModel === "epd7" ? "54%" : "70%";
  const screenBoxStyle: React.CSSProperties = isLandscape
    ? {
        height: screenExtentPct,
        maxWidth: "88%",
        aspectRatio: `${screenRatioW} / ${screenRatioH}`,
      }
    : {
        width: screenExtentPct,
        maxHeight: "88%",
        aspectRatio: `${screenRatioW} / ${screenRatioH}`,
      };

  const isLightFrame = colorId === "white" || colorId === "mint-green";
  const isDarkFrame = colorId === "matte-black-grain" || colorId === "wenge";

  return (
    <div
      className={`flex w-full flex-col items-center justify-center ${
        size === "hero" ? "gap-6" : "gap-4"
      } ${className}`}
    >
      {/* Real paperlesspaper Wood/Matte Gallery Frame (crisp mitered gallery corners) */}
      <div
        data-testid="frame-outer"
        style={{
          aspectRatio: `${outerRatioW} / ${outerRatioH}`,
          padding: `${bezelPadPx}px`,
          backgroundColor: colorSpec.swatchHex,
        }}
        className={`relative w-full ${maxWClass} rounded-[3px] shadow-[0_16px_32px_-12px_rgba(0,0,0,0.48),0_4px_12px_rgba(0,0,0,0.22)] ring-1 ${
          isLightFrame ? "ring-stone-400/70" : "ring-black/35 dark:ring-white/15"
        }`}
      >
        {/* Subtle authentic ash/oak wood grain when applicable */}
        {colorSpec.hasWoodGrain && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-[3px] ${
              isDarkFrame ? "opacity-20" : isLightFrame ? "opacity-[0.07]" : "opacity-25"
            }`}
            style={{
              backgroundImage:
                "repeating-linear-gradient(92deg, rgba(0,0,0,0.16) 0px, rgba(0,0,0,0.16) 1px, transparent 1px, transparent 5px), repeating-linear-gradient(178deg, rgba(255,255,255,0.10) 0px, rgba(255,255,255,0.10) 2px, transparent 2px, transparent 11px)",
            }}
          />
        )}

        {/* Outer bevel & inner frame rabbet shadow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),inset_0_-2px_4px_rgba(0,0,0,0.28)]"
        />

        {/* Crisp neutral-white paperlesspaper Passepartout Mat (#F2F3F4) */}
        <div className="relative flex h-full w-full items-center justify-center rounded-[1px] bg-[#f2f3f4] shadow-[inset_0_2px_7px_rgba(0,0,0,0.28)] ring-1 ring-black/15">
          {/* 45-degree beveled white cutout edge & recessed Spectra-6 E-Ink panel (#A0AAB3) */}
          <div
            data-testid="frame-screen"
            style={screenBoxStyle}
            className="relative overflow-hidden bg-[#a0aab3] shadow-[inset_0_2px_5px_rgba(0,0,0,0.34),0_0_0_2px_rgba(255,255,255,0.92)]"
          >
            {showStandby ? (
              <div className="flex h-full w-full select-none flex-col items-center justify-center p-4 text-center">
                <div className="mb-2.5 flex items-center gap-1" aria-hidden="true">
                  {[
                    "#171a21",
                    "#e6eaee",
                    "#b91c1c",
                    "#ca8a04",
                    "#1d4ed8",
                    "#15803d",
                  ].map((hex) => (
                    <span
                      key={hex}
                      style={{ backgroundColor: hex }}
                      className={`rounded-[1px] border border-black/30 ${
                        size === "hero" ? "h-2 w-3" : "h-1.5 w-2"
                      }`}
                    />
                  ))}
                </div>
                <div
                  className={`font-bold tracking-tight text-stone-900/80 ${
                    size === "hero" ? "text-xs sm:text-[13px]" : "text-[10px]"
                  }`}
                >
                  {!hasModules || !device.activeModuleInstanceId
                    ? tr("Keine Anzeige aktiv", "No screen active")
                    : tr("Vorschau nicht verfügbar", "Preview unavailable")}
                </div>
                {size === "hero" && (
                  <p className="mt-1.5 max-w-[85%] text-[10.5px] leading-snug text-stone-800/70">
                    {!hasModules
                      ? tr(
                          "Lege unter „Anzeigen“ dein erstes Modul an.",
                          "Create your first screen under Screens."
                        )
                      : !device.activeModuleInstanceId
                        ? tr(
                            "Aktiviere unter „Zeitpläne“ eine Regel.",
                            "Enable a rule under Schedules."
                          )
                        : tr(
                            "Klicke unten auf „Jetzt aktualisieren“.",
                            "Click Refresh now below to render."
                          )}
                  </p>
                )}
              </div>
            ) : (
              <img
                src={src}
                alt={`${device.name} (${profile.shortName})`}
                onError={() => setImgError(true)}
                className="h-full w-full object-contain"
                loading="lazy"
              />
            )}
            {/* Subtle UV70 anti-glare museum glass sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "linear-gradient(132deg, rgba(255,255,255,0.11) 0%, rgba(255,255,255,0.03) 34%, transparent 52%)",
              }}
            />
          </div>
        </div>
      </div>

      {/* Hardware Spec Plaque — 2 balanced museum placard lines without dangling middots */}
      <div className="relative z-10 flex flex-col items-center rounded-2xl border border-stone-200/90 bg-white px-4 py-2 text-center shadow-sm dark:border-white/[0.08] dark:bg-[#141821]">
        <div className="text-[11px] font-bold tracking-tight text-stone-900 dark:text-zinc-100">
          paperlesspaper {profile.shortName}
        </div>
        {size === "hero" ? (
          <div className="mt-0.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-stone-500 dark:text-zinc-400">
            <span>{colorLabel}</span>
            <span className="opacity-40" aria-hidden="true">
              ·
            </span>
            <span>{isLandscape ? tr("Querformat", "Landscape") : tr("Hochformat", "Portrait")}</span>
            <span className="opacity-40" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums">{dimsLabel}</span>
          </div>
        ) : (
          <div className="mt-0.5 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-[10.5px] font-medium text-stone-500 dark:text-zinc-400">
            <span className="whitespace-nowrap">{colorLabel}</span>
            <span className="opacity-40" aria-hidden="true">
              ·
            </span>
            <span className="whitespace-nowrap">
              {isLandscape ? tr("Querformat", "Landscape") : tr("Hochformat", "Portrait")}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
