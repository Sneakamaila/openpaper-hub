import { z } from "zod";

export const DisplayModelSchema = z.enum(["epd13", "epd7"]);
export type DisplayModel = z.infer<typeof DisplayModelSchema>;

export const OrientationModeSchema = z.enum(["portrait", "landscape", "auto"]);
export type OrientationMode = z.infer<typeof OrientationModeSchema>;

export const LandscapeRotationSchema = z.union([z.literal(90), z.literal(270)]);
export type LandscapeRotation = z.infer<typeof LandscapeRotationSchema>;

export type PhysicalRotation = 0 | 90 | 180 | 270;

export interface DisplayProfile {
  model: DisplayModel;
  name: string;
  sizeInches: number;
  physicalWidth: number;
  physicalHeight: number;
  nativeOrientation: "portrait" | "landscape";
  bmpPayloadBytes: number;
  bmpTotalBytes: number;
}

export const DISPLAY_PROFILES: Record<DisplayModel, DisplayProfile> = {
  epd13: {
    model: "epd13",
    name: 'Open Paper L (13,3")',
    sizeInches: 13.3,
    physicalWidth: 1200,
    physicalHeight: 1600,
    nativeOrientation: "portrait",
    bmpPayloadBytes: (1200 * 1600) / 2, // 960,000
    bmpTotalBytes: 118 + (1200 * 1600) / 2, // 960,118
  },
  epd7: {
    model: "epd7",
    name: 'Open Paper 7 (7,3")',
    sizeInches: 7.3,
    physicalWidth: 800,
    physicalHeight: 480,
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
