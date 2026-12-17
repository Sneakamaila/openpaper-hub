import { z } from "zod";

export const AppLanguageSchema = z.enum(["de", "en"]);
export type AppLanguage = z.infer<typeof AppLanguageSchema>;

export const DisplayModelSchema = z.enum(["epd13", "epd7"]);
export type DisplayModel = z.infer<typeof DisplayModelSchema>;

export const OrientationModeSchema = z.enum(["portrait", "landscape", "auto"]);
export type OrientationMode = z.infer<typeof OrientationModeSchema>;

export const LandscapeRotationSchema = z.union([z.literal(90), z.literal(270)]);
export type LandscapeRotation = z.infer<typeof LandscapeRotationSchema>;

export const FrameColorIdSchema = z.enum([
  "natural-ash",
  "matte-black-grain",
  "white",
  "wenge",
  "mint-green",
  "bright-red",
  "gray",
  "solid-oak",
]);
export type FrameColorId = z.infer<typeof FrameColorIdSchema>;

export interface FrameColorSpec {
  id: FrameColorId;
  swatchHex: string;
  hasWoodGrain: boolean;
  models: ReadonlyArray<DisplayModel>;
  label: { de: string; en: string };
  epd7Label?: { de: string; en: string };
}

export const FRAME_COLOR_CATALOG: ReadonlyArray<FrameColorSpec> = [
  {
    id: "natural-ash",
    swatchHex: "#D0B28B",
    hasWoodGrain: true,
    models: ["epd13", "epd7"],
    label: { de: "Ahorn natur", en: "Natural Maple" },
    epd7Label: { de: "Echtholz (Esche)", en: "Solid Ash (Natural)" },
  },
  {
    id: "matte-black-grain",
    swatchHex: "#181818",
    hasWoodGrain: true,
    models: ["epd13", "epd7"],
    label: { de: "Mattschwarz gemasert", en: "Matte Black Grain" },
    epd7Label: { de: "Schwarz", en: "Black" },
  },
  {
    id: "white",
    swatchHex: "#F5F5F3",
    hasWoodGrain: true,
    models: ["epd13", "epd7"],
    label: { de: "Weiß", en: "White" },
  },
  {
    id: "wenge",
    swatchHex: "#514039",
    hasWoodGrain: true,
    models: ["epd13"],
    label: { de: "Wenge", en: "Wenge" },
  },
  {
    id: "mint-green",
    swatchHex: "#A8CDBB",
    hasWoodGrain: false,
    models: ["epd13"],
    label: { de: "Mintgrün", en: "Mint Green" },
  },
  {
    id: "bright-red",
    swatchHex: "#F51B12",
    hasWoodGrain: false,
    models: ["epd13"],
    label: { de: "Leuchthellrot", en: "Bright Red" },
  },
  {
    id: "gray",
    swatchHex: "#5E5F5B",
    hasWoodGrain: false,
    models: ["epd13"],
    label: { de: "Grau", en: "Gray" },
  },
  {
    id: "solid-oak",
    swatchHex: "#B7976D",
    hasWoodGrain: true,
    models: ["epd13"],
    label: { de: "Echtholz Eiche", en: "Solid Oak" },
  },
];

export function getFrameColorsForModel(model: DisplayModel): FrameColorSpec[] {
  return FRAME_COLOR_CATALOG.filter((c) => c.models.includes(model));
}

export function resolveFrameColorForModel(
  model: DisplayModel,
  color?: string | null
): FrameColorId {
  const match = FRAME_COLOR_CATALOG.find((c) => c.id === color && c.models.includes(model));
  return match ? match.id : "natural-ash";
}

export type PhysicalRotation = 0 | 90 | 180 | 270;

export interface DisplayProfile {
  model: DisplayModel;
  name: string;
  shortName: string;
  sizeInches: number;
  physicalWidth: number;
  physicalHeight: number;
  outerWidthMm: number;
  outerHeightMm: number;
  visibleWidthMm: number;
  visibleHeightMm: number;
  depthMm: number;
  nativeOrientation: "portrait" | "landscape";
  bmpPayloadBytes: number;
  bmpTotalBytes: number;
}

export const DISPLAY_PROFILES: Record<DisplayModel, DisplayProfile> = {
  epd13: {
    model: "epd13",
    name: 'paperlesspaper OpenPaper L (13.3")',
    shortName: "OpenPaper L",
    sizeInches: 13.3,
    physicalWidth: 1200,
    physicalHeight: 1600,
    outerWidthMm: 319,
    outerHeightMm: 395,
    visibleWidthMm: 200,
    visibleHeightMm: 268,
    depthMm: 33,
    nativeOrientation: "portrait",
    bmpPayloadBytes: (1200 * 1600) / 2, // 960,000
    bmpTotalBytes: 118 + (1200 * 1600) / 2, // 960,118
  },
  epd7: {
    model: "epd7",
    name: 'paperlesspaper OpenPaper 7 (7.3")',
    shortName: "OpenPaper 7",
    sizeInches: 7.3,
    physicalWidth: 800,
    physicalHeight: 480,
    outerWidthMm: 180,
    outerHeightMm: 240,
    visibleWidthMm: 95,
    visibleHeightMm: 159,
    depthMm: 30,
    nativeOrientation: "landscape",
    bmpPayloadBytes: (800 * 480) / 2, // 192,000
    bmpTotalBytes: 118 + (800 * 480) / 2, // 192,118
  },
};

export interface LogicalDimensions {
  logicalWidth: number;
  logicalHeight: number;
  physicalWidth: number;
  physicalHeight: number;
  orientation: "portrait" | "landscape";
  /** Clockwise degrees to rotate the logical image so it matches physical panel orientation. */
  needsRotation: PhysicalRotation;
}

/**
 * Resolves logical canvas dimensions and required clockwise pixel rotation before
 * writing the physical 4-bit BMP.
 *
 * Firmware orientation sensor values:
 * - 0 and 2: native resting orientation (e.g. portrait on epd13, landscape on epd7)
 * - 1 and 3: rotated 90° (landscape on epd13, portrait on epd7)
 */
export function getLogicalDimensions(
  model: DisplayModel,
  orientationMode: OrientationMode,
  lastSensorOrientation?: number | null,
  landscapeRotation: LandscapeRotation = 90
): LogicalDimensions {
  const profile = DISPLAY_PROFILES[model];

  let targetOrientation: "portrait" | "landscape";
  if (orientationMode === "auto") {
    if (lastSensorOrientation === 1 || lastSensorOrientation === 3) {
      targetOrientation = profile.nativeOrientation === "portrait" ? "landscape" : "portrait";
    } else {
      targetOrientation = profile.nativeOrientation;
    }
  } else {
    targetOrientation = orientationMode;
  }

  if (targetOrientation === profile.nativeOrientation) {
    return {
      logicalWidth: profile.physicalWidth,
      logicalHeight: profile.physicalHeight,
      physicalWidth: profile.physicalWidth,
      physicalHeight: profile.physicalHeight,
      orientation: targetOrientation,
      needsRotation: 0,
    };
  }

  // Non-native orientation: swap logical dimensions and apply 90 or 270 CW rotation
  let rotation: PhysicalRotation = landscapeRotation;
  if (orientationMode === "auto" && lastSensorOrientation === 3) {
    rotation = landscapeRotation === 90 ? 270 : 90;
  }

  return {
    logicalWidth: profile.physicalHeight,
    logicalHeight: profile.physicalWidth,
    physicalWidth: profile.physicalWidth,
    physicalHeight: profile.physicalHeight,
    orientation: targetOrientation,
    needsRotation: rotation,
  };
}
