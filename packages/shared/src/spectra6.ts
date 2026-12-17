import { z } from "zod";
import type { DisplayModel } from "./displays.js";

export const SPECTRA6_COLOR_INDICES = {
  black: 0,
  blue: 1,
  green: 2,
  red: 3,
  yellow: 5,
  white: 6,
} as const;

export type SpectraColorName = keyof typeof SPECTRA6_COLOR_INDICES;
export type SpectraColorIndex = (typeof SPECTRA6_COLOR_INDICES)[SpectraColorName];

export interface SpectraPaletteEntry {
  id: SpectraColorName;
  name: string;
  index: SpectraColorIndex;
  deviceHex: string;
  deviceRgb: readonly [number, number, number];
  measuredRgb: readonly [number, number, number];
  /** Lighting-corrected sRGB value calibrated for reflective Spectra-6 panels */
  calibratedRgb: readonly [number, number, number];
  calibratedHex: string;
  /** Real hardware reflectance pigment sRGB measured on paperlesspaper OpenPaper L (matte white-balanced) */
  previewRgb: readonly [number, number, number];
  previewHex: string;
}

/**
 * Independent white-balance gain factors compensating for warm ambient indoor viewing
 * over measured 6-pigment E-Ink panel reflectance values.
 */
export const SPECTRA6_WHITE_BALANCE_GAIN: readonly [number, number, number] = [1.58, 1.46, 1.38];

function applyWhiteBalanceGain(
  rgb: readonly [number, number, number]
): readonly [number, number, number] {
  const [gr, gg, gb] = SPECTRA6_WHITE_BALANCE_GAIN;
  return [
    Math.max(0, Math.min(255, Math.round(rgb[0] * gr))),
    Math.max(0, Math.min(255, Math.round(rgb[1] * gg))),
    Math.max(0, Math.min(255, Math.round(rgb[2] * gb))),
  ];
}

function rgbToHex(rgb: readonly [number, number, number]): string {
  return "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");
}

const RAW_CALIBRATED_PALETTE_ENTRIES: ReadonlyArray<{
  id: SpectraColorName;
  name: string;
  index: SpectraColorIndex;
  deviceHex: string;
  deviceRgb: readonly [number, number, number];
  measuredRgb: readonly [number, number, number];
  previewRgb: readonly [number, number, number];
}> = [
  {
    id: "black",
    name: "Schwarz",
    index: 0,
    deviceHex: "#000000",
    deviceRgb: [0, 0, 0],
    measuredRgb: [21, 19, 32],
    previewRgb: [24, 24, 30],
  },
  {
    id: "blue",
    name: "Blau",
    index: 1,
    deviceHex: "#0000FF",
    deviceRgb: [0, 0, 255],
    measuredRgb: [39, 72, 125],
    previewRgb: [46, 85, 146],
  },
  {
    id: "green",
    name: "Grün",
    index: 2,
    deviceHex: "#00FF00",
    deviceRgb: [0, 255, 0],
    measuredRgb: [51, 66, 59],
    previewRgb: [54, 74, 66],
  },
  {
    id: "red",
    name: "Rot",
    index: 3,
    deviceHex: "#FF0000",
    deviceRgb: [255, 0, 0],
    measuredRgb: [87, 24, 17],
    previewRgb: [122, 38, 30],
  },
  {
    id: "yellow",
    name: "Gelb",
    index: 5,
    deviceHex: "#FFFF00",
    deviceRgb: [255, 255, 0],
    measuredRgb: [147, 132, 49],
    previewRgb: [180, 160, 36],
  },
  {
    id: "white",
    name: "Weiß",
    index: 6,
    deviceHex: "#FFFFFF",
    deviceRgb: [255, 255, 255],
    measuredRgb: [140, 150, 152],
    previewRgb: [160, 170, 179],
  },
];

export const CALIBRATED_SPECTRA6_PALETTE: ReadonlyArray<SpectraPaletteEntry> =
  RAW_CALIBRATED_PALETTE_ENTRIES.map((e) => {
    const calibratedRgb = applyWhiteBalanceGain(e.measuredRgb);
    return {
      ...e,
      calibratedRgb,
      calibratedHex: rgbToHex(calibratedRgb),
      previewHex: rgbToHex(e.previewRgb),
    };
  });

/**
 * High-saturation Spectra-6 palette tuned for crisp graphic and poster rendering.
 */
export const SPECTRA6_VIVID_PALETTE: ReadonlyArray<SpectraPaletteEntry> = [
  { ...CALIBRATED_SPECTRA6_PALETTE[0]!, calibratedRgb: [31, 34, 38], calibratedHex: "#1f2226" },
  { ...CALIBRATED_SPECTRA6_PALETTE[1]!, calibratedRgb: [65, 108, 225], calibratedHex: "#416ce1" },
  { ...CALIBRATED_SPECTRA6_PALETTE[2]!, calibratedRgb: [6, 116, 6], calibratedHex: "#067406" },
  { ...CALIBRATED_SPECTRA6_PALETTE[3]!, calibratedRgb: [234, 72, 67], calibratedHex: "#ea4843" },
  { ...CALIBRATED_SPECTRA6_PALETTE[4]!, calibratedRgb: [219, 213, 41], calibratedHex: "#dbd529" },
  { ...CALIBRATED_SPECTRA6_PALETTE[5]!, calibratedRgb: [214, 214, 214], calibratedHex: "#d6d6d6" },
];

function buildDkeMeasuredPalette(
  measuredById: Record<SpectraColorName, readonly [number, number, number]>
): ReadonlyArray<SpectraPaletteEntry> {
  return CALIBRATED_SPECTRA6_PALETTE.map((base) => {
    const rgb = measuredById[base.id];
    const hex = rgbToHex(rgb);
    return {
      ...base,
      measuredRgb: rgb,
      calibratedRgb: rgb,
      calibratedHex: hex,
      previewRgb: rgb,
      previewHex: hex,
    };
  });
}

/**
 * Official Spyder Checkr 24 camera measurements from paperlesspaper docs (DEPG1330RTE133F5HP, 13.3").
 */
export const DKE_EPD13_PALETTE: ReadonlyArray<SpectraPaletteEntry> = buildDkeMeasuredPalette({
  black: [33, 42, 57],
  blue: [7, 87, 173],
  green: [78, 107, 88],
  red: [163, 33, 44],
  yellow: [207, 191, 33],
  white: [192, 192, 197],
});

/**
 * Official Spyder Checkr 24 camera measurements from paperlesspaper docs (DEPG0730RTE730F0HP, 7.3").
 */
export const DKE_EPD7_PALETTE: ReadonlyArray<SpectraPaletteEntry> = buildDkeMeasuredPalette({
  black: [49, 55, 64],
  blue: [0, 80, 138],
  green: [71, 106, 86],
  red: [118, 37, 36],
  yellow: [181, 173, 46],
  white: [168, 156, 160],
});

export const PaletteModeSchema = z.enum(["calibrated", "vivid", "measured-dke"]);
export type PaletteMode = z.infer<typeof PaletteModeSchema>;

export function getSpectra6Palette(
  paletteMode: PaletteMode,
  model: DisplayModel = "epd13"
): ReadonlyArray<SpectraPaletteEntry> {
  if (paletteMode === "measured-dke") {
    return model === "epd7" ? DKE_EPD7_PALETTE : DKE_EPD13_PALETTE;
  }
  const base = paletteMode === "vivid" ? SPECTRA6_VIVID_PALETTE : CALIBRATED_SPECTRA6_PALETTE;
  if (model !== "epd7") {
    return base;
  }
  const epd7ById = new Map(DKE_EPD7_PALETTE.map((e) => [e.id, e]));
  return base.map((entry) => {
    const measured = epd7ById.get(entry.id)!;
    return {
      ...entry,
      previewRgb: measured.previewRgb,
      previewHex: measured.previewHex,
    };
  });
}

export const DitherPresetSchema = z.enum([
  "auto",
  "photo-calibrated",
  "photo-vivid",
  "editorial-crisp",
  "editorial-hybrid",
  "poster-art",
]);
export type DitherPreset = z.infer<typeof DitherPresetSchema>;

export const DitherAlgorithmSchema = z.enum([
  "floyd-steinberg",
  "sierra3",
  "atkinson",
  "stucki",
  "blue-noise",
  "nearest",
]);
export type DitherAlgorithm = z.infer<typeof DitherAlgorithmSchema>;

export const ColorMatchingModeSchema = z.enum(["lab", "chroma", "redmean"]);
export type ColorMatchingMode = z.infer<typeof ColorMatchingModeSchema>;

export const ToneMappingModeSchema = z.enum(["scurve", "linear"]);
export type ToneMappingMode = z.infer<typeof ToneMappingModeSchema>;

export const DitherSettingsSchema = z.object({
  preset: DitherPresetSchema.default("photo-calibrated"),
  algorithm: DitherAlgorithmSchema.default("floyd-steinberg"),
  serpentine: z.boolean().default(true),
  /** Exposure / brightness adjustment in [-0.5, 0.5] */
  exposure: z.number().min(-0.5).max(0.5).default(0.05),
  /** Contrast adjustment in [-0.5, 0.5] */
  contrast: z.number().min(-0.5).max(0.5).default(0.1),
  /** Saturation adjustment in [-0.5, 0.8] */
  saturation: z.number().min(-0.5).max(0.8).default(0.15),
  /** Dynamic range percentile / LAB lightness compression tuned for reflective E-Ink */
  dynamicRangeCompression: z.boolean().default(true),
  /** Palette mode: calibrated, vivid, or official DKE panel measurements */
  paletteMode: PaletteModeSchema.default("calibrated"),
  /** Color distance metric used when selecting quantized inks */
  colorMatching: ColorMatchingModeSchema.default("lab"),
  /** Project out-of-gamut source RGB onto reachable ink convex hull before error diffusion */
  gamutProjection: z.boolean().default(true),
  /** Spatial detection & protection of crisp text/graphics regions alongside photos */
  protectTextAndGraphics: z.boolean().default(false),
  /** Automatically diagnose & rescue low-contrast, sepia/parchment, or collapsed photo regions */
  autoImageRescue: z.boolean().default(true),
  /** Photographic S-curve vs linear contrast tone mapping */
  toneMappingMode: ToneMappingModeSchema.default("scurve"),
  /** Protect exact Spectra-6 device colors (#000/#FFF/#F00/#00F/#0F0/#FF0) from dither noise */
  snapPureColors: z.boolean().default(false),
});
export type DitherSettings = z.infer<typeof DitherSettingsSchema>;

export const DITHER_PRESET_DEFAULTS: Record<DitherPreset, DitherSettings> = {
  auto: {
    preset: "auto",
    algorithm: "floyd-steinberg",
    serpentine: true,
    exposure: 0.04,
    contrast: 0.08,
    saturation: 0.14,
    dynamicRangeCompression: true,
    paletteMode: "calibrated",
    colorMatching: "lab",
    gamutProjection: true,
    protectTextAndGraphics: false,
    autoImageRescue: true,
    toneMappingMode: "scurve",
    snapPureColors: false,
  },
  "photo-calibrated": {
    preset: "photo-calibrated",
    algorithm: "floyd-steinberg",
    serpentine: true,
    exposure: 0.09,
    contrast: 0.12,
    saturation: 0.2,
    dynamicRangeCompression: true,
    paletteMode: "calibrated",
    colorMatching: "lab",
    gamutProjection: true,
    protectTextAndGraphics: false,
    autoImageRescue: true,
    toneMappingMode: "scurve",
    snapPureColors: false,
  },
  "photo-vivid": {
    preset: "photo-vivid",
    algorithm: "floyd-steinberg",
    serpentine: true,
    exposure: 0.04,
    contrast: 0.16,
    saturation: 0.32,
    dynamicRangeCompression: true,
    paletteMode: "vivid",
    colorMatching: "chroma",
    gamutProjection: true,
    protectTextAndGraphics: false,
    autoImageRescue: true,
    toneMappingMode: "scurve",
    snapPureColors: false,
  },
  "editorial-crisp": {
    preset: "editorial-crisp",
    algorithm: "sierra3",
    serpentine: true,
    exposure: 0,
    contrast: 0.05,
    saturation: 0.1,
    dynamicRangeCompression: false,
    paletteMode: "vivid",
    colorMatching: "lab",
    gamutProjection: true,
    protectTextAndGraphics: true,
    autoImageRescue: false,
    toneMappingMode: "linear",
    snapPureColors: true,
  },
  "editorial-hybrid": {
    preset: "editorial-hybrid",
    algorithm: "sierra3",
    serpentine: true,
    exposure: 0.03,
    contrast: 0.1,
    saturation: 0.15,
    dynamicRangeCompression: false,
    paletteMode: "calibrated",
    colorMatching: "lab",
    gamutProjection: true,
    protectTextAndGraphics: true,
    autoImageRescue: true,
    toneMappingMode: "linear",
    snapPureColors: true,
  },
  "poster-art": {
    preset: "poster-art",
    algorithm: "blue-noise",
    serpentine: true,
    exposure: 0.02,
    contrast: 0.18,
    saturation: 0.28,
    dynamicRangeCompression: false,
    paletteMode: "vivid",
    colorMatching: "chroma",
    gamutProjection: true,
    protectTextAndGraphics: false,
    autoImageRescue: true,
    toneMappingMode: "scurve",
    snapPureColors: false,
  },
};

export function resolveDitherSettings(partial?: Partial<DitherSettings> | null): DitherSettings {
  const preset = partial?.preset ?? "photo-calibrated";
  const base = DITHER_PRESET_DEFAULTS[preset] ?? DITHER_PRESET_DEFAULTS["photo-calibrated"];
  return DitherSettingsSchema.parse({ ...base, ...partial });
}
