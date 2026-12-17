import crypto from "node:crypto";
import sharp from "sharp";
import {
  getSpectra6Palette,
  resolveDitherSettings,
  type DisplayModel,
  type DitherAlgorithm,
  type DitherSettings,
  type PhysicalRotation,
  type SpectraPaletteEntry,
} from "@openpaper/shared";
import { encode4BitBmp, rotateColorIndices } from "./bmpEncoder.js";
import {
  getBlueNoiseThreshold,
  getRgbHue,
  getRgbSaturation,
  labDistSq,
  prepareAdjustedRgb,
  redmeanDistSq,
  rgbToLab,
} from "./colorSpace.js";
import { createPaletteGamutProjector, type RgbTriplet } from "./paletteGamut.js";
import { classifyImageForAutoPreset, detectTextAndGraphicsMask } from "./textGraphicsMask.js";

interface DiffusionTap {
  dx: number;
  dy: number;
  weight: number;
}

const DIFFUSION_KERNELS: Record<
  Exclude<DitherAlgorithm, "nearest" | "blue-noise">,
  { divisor: number; taps: DiffusionTap[] }
> = {
  "floyd-steinberg": {
    divisor: 16,
    taps: [
      { dx: 1, dy: 0, weight: 7 },
      { dx: -1, dy: 1, weight: 3 },
      { dx: 0, dy: 1, weight: 5 },
      { dx: 1, dy: 1, weight: 1 },
    ],
  },
  sierra3: {
    divisor: 32,
    taps: [
      { dx: 1, dy: 0, weight: 5 },
      { dx: 2, dy: 0, weight: 3 },
      { dx: -2, dy: 1, weight: 2 },
      { dx: -1, dy: 1, weight: 4 },
      { dx: 0, dy: 1, weight: 5 },
      { dx: 1, dy: 1, weight: 4 },
      { dx: 2, dy: 1, weight: 2 },
      { dx: -1, dy: 2, weight: 2 },
      { dx: 0, dy: 2, weight: 3 },
      { dx: 1, dy: 2, weight: 2 },
    ],
  },
  atkinson: {
    divisor: 8,
    taps: [
      { dx: 1, dy: 0, weight: 1 },
      { dx: 2, dy: 0, weight: 1 },
      { dx: -1, dy: 1, weight: 1 },
      { dx: 0, dy: 1, weight: 1 },
      { dx: 1, dy: 1, weight: 1 },
      { dx: 0, dy: 2, weight: 1 },
    ],
  },
  stucki: {
    divisor: 42,
    taps: [
      { dx: 1, dy: 0, weight: 8 },
      { dx: 2, dy: 0, weight: 4 },
      { dx: -2, dy: 1, weight: 2 },
      { dx: -1, dy: 1, weight: 4 },
      { dx: 0, dy: 1, weight: 8 },
      { dx: 1, dy: 1, weight: 4 },
      { dx: 2, dy: 1, weight: 2 },
      { dx: -2, dy: 2, weight: 1 },
      { dx: -1, dy: 2, weight: 2 },
      { dx: 0, dy: 2, weight: 4 },
      { dx: 1, dy: 2, weight: 2 },
      { dx: 2, dy: 2, weight: 1 },
    ],
  },
};

function resolveEffectiveSettings(
  base: DitherSettings,
  rgbBytes: Uint8Array,
  width: number,
  height: number
): DitherSettings {
  if (base.preset !== "auto") return base;
  const kind = classifyImageForAutoPreset(rgbBytes, width, height);
  if (kind === "graphic-text") {
    return {
      ...base,
      algorithm: "sierra3",
      colorMatching: "lab",
      gamutProjection: true,
      protectTextAndGraphics: true,
      snapPureColors: true,
      toneMappingMode: "linear",
      dynamicRangeCompression: false,
      exposure: 0.02,
      contrast: 0.06,
      saturation: 0.14,
      serpentine: true,
    };
  }
  if (kind === "mixed-editorial") {
    return {
      ...base,
      algorithm: "sierra3",
      colorMatching: "lab",
      gamutProjection: true,
      protectTextAndGraphics: true,
      snapPureColors: true,
      toneMappingMode: "linear",
      dynamicRangeCompression: false,
      exposure: 0.06,
      contrast: 0.08,
      saturation: 0.18,
      serpentine: true,
    };
  }
  return {
    ...base,
    algorithm: "floyd-steinberg",
    colorMatching: "lab",
    gamutProjection: true,
    protectTextAndGraphics: false,
    snapPureColors: false,
    toneMappingMode: "scurve",
    dynamicRangeCompression: true,
    exposure: 0.07,
    contrast: 0.1,
    saturation: 0.18,
    serpentine: true,
  };
}

/**
 * Detects antialiased UI and text edges rendered against solid Spectra-6 backgrounds
 * and snaps them directly to crisp ink colors before error diffusion, eliminating
 * LCD subpixel fringes, grayscale quantization noise, and halftone gaps.
 */
function buildCrispUiSnapMap(
  rgbBytes: Uint8Array,
  width: number,
  height: number,
  palette: ReadonlyArray<SpectraPaletteEntry>
): Int8Array {
  const total = width * height;
  const snapMap = new Int8Array(total);
  snapMap.fill(-1);

  const whiteIdx = palette.find((p) => p.id === "white")!.index;
  const blackIdx = palette.find((p) => p.id === "black")!.index;
  const redIdx = palette.find((p) => p.id === "red")!.index;
  const blueIdx = palette.find((p) => p.id === "blue")!.index;
  const greenIdx = palette.find((p) => p.id === "green")!.index;
  const yellowIdx = palette.find((p) => p.id === "yellow")!.index;

  // Pass 1: Classify exact pure background/foreground pixels
  // 0=other, 1=white, 2=black, 3=red, 4=blue, 5=green, 6=yellow
  const pureCode = new Uint8Array(total);
  for (let p = 0; p < total; p++) {
    const i = p * 3;
    const r = rgbBytes[i]!;
    const g = rgbBytes[i + 1]!;
    const b = rgbBytes[i + 2]!;
    if (r >= 252 && g >= 252 && b >= 252) pureCode[p] = 1;
    else if (r <= 3 && g <= 3 && b <= 3) pureCode[p] = 2;
    else if (r >= 252 && g <= 3 && b <= 3) pureCode[p] = 3;
    else if (r <= 3 && g <= 3 && b >= 252) pureCode[p] = 4;
    else if (r <= 3 && g >= 252 && b <= 3) pureCode[p] = 5;
    else if (r >= 252 && g >= 252 && b <= 3) pureCode[p] = 6;
  }

  // Pass 2: Snap linear 2-color antialiased glyph edges backed by pure UI fills
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - 2);
    const y1 = Math.min(height - 1, y + 2);
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      if (pureCode[p] !== 0) continue;

      const i = p * 3;
      const r = rgbBytes[i]!;
      const g = rgbBytes[i + 1]!;
      const b = rgbBytes[i + 2]!;

      const isAchromatic = Math.max(r, g, b) - Math.min(r, g, b) <= 6;
      const isBlackYellow = !isAchromatic && b <= 6 && Math.abs(r - g) <= 6;
      const isBlueWhite = !isAchromatic && b >= 249 && Math.abs(r - g) <= 6;
      const isRedWhite = !isAchromatic && r >= 249 && Math.abs(g - b) <= 6;
      const isGreenWhite = !isAchromatic && g >= 249 && Math.abs(r - b) <= 6;
      const isGreenBlack = !isAchromatic && r <= 6 && b <= 6;

      if (
        !isAchromatic &&
        !isBlackYellow &&
        !isBlueWhite &&
        !isRedWhite &&
        !isGreenWhite &&
        !isGreenBlack
      ) {
        continue;
      }

      let whiteCnt = 0;
      let blackCnt = 0;
      let redCnt = 0;
      let blueCnt = 0;
      let greenCnt = 0;
      let yellowCnt = 0;

      const x0 = Math.max(0, x - 2);
      const x1 = Math.min(width - 1, x + 2);
      for (let ny = y0; ny <= y1; ny++) {
        const rowOff = ny * width;
        for (let nx = x0; nx <= x1; nx++) {
          const code = pureCode[rowOff + nx]!;
          if (code === 1) whiteCnt++;
          else if (code === 2) blackCnt++;
          else if (code === 3) redCnt++;
          else if (code === 4) blueCnt++;
          else if (code === 5) greenCnt++;
          else if (code === 6) yellowCnt++;
        }
      }

      if (isAchromatic) {
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        if (whiteCnt >= 4 && whiteCnt >= blackCnt) {
          snapMap[p] = luma <= 155 ? blackIdx : whiteIdx;
        } else if (blackCnt >= 4 && blackCnt > whiteCnt) {
          snapMap[p] = luma <= 115 ? blackIdx : whiteIdx;
        }
      } else if (isBlackYellow) {
        if (yellowCnt >= 4 && yellowCnt >= blackCnt) {
          snapMap[p] = r <= 165 ? blackIdx : yellowIdx;
        } else if (blackCnt >= 4) {
          snapMap[p] = r <= 128 ? blackIdx : yellowIdx;
        }
      } else if (isBlueWhite) {
        if (whiteCnt >= 4 && whiteCnt >= blueCnt) {
          snapMap[p] = r <= 170 ? blueIdx : whiteIdx;
        } else if (blueCnt >= 4) {
          snapMap[p] = r <= 115 ? blueIdx : whiteIdx;
        }
      } else if (isRedWhite) {
        if (whiteCnt >= 4 && whiteCnt >= redCnt) {
          snapMap[p] = g <= 170 ? redIdx : whiteIdx;
        } else if (redCnt >= 4) {
          snapMap[p] = g <= 115 ? redIdx : whiteIdx;
        }
      } else if (isGreenWhite) {
        if (whiteCnt >= 4 && whiteCnt >= greenCnt) {
          snapMap[p] = r <= 170 ? greenIdx : whiteIdx;
        } else if (greenCnt >= 4) {
          snapMap[p] = r <= 115 ? greenIdx : whiteIdx;
        }
      } else if (isGreenBlack) {
        if (greenCnt >= 4 && greenCnt >= blackCnt) {
          snapMap[p] = g >= 90 ? greenIdx : blackIdx;
        } else if (blackCnt >= 4) {
          snapMap[p] = g >= 128 ? greenIdx : blackIdx;
        }
      }
    }
  }

  return snapMap;
}

export interface Spectra6PipelineOptions {
  logicalWidth: number;
  logicalHeight: number;
  physicalRotation: PhysicalRotation;
  displayModel?: DisplayModel;
  ditherSettings?: Partial<DitherSettings>;
  fit?: "cover" | "contain";
}

export interface Spectra6PipelineResult {
  logicalWidth: number;
  logicalHeight: number;
  physicalWidth: number;
  physicalHeight: number;
  /** Color indices (values in {0,1,2,3,5,6}) in logical upright layout */
  logicalIndices: Uint8Array;
  /** Physical 4-bit top-down BMP ready for ESP32 firmware */
  bmpBuffer: Buffer;
  /** Short deterministic 16-hex ETag of the BMP payload */
  etag: string;
  /** Realistic Spectra-6 simulated PNG in logical upright orientation */
  simPngBuffer: Buffer;
  /** Original pre-dither PNG in logical upright orientation */
  origPngBuffer: Buffer;
}

/**
 * Converts any input image buffer into:
 * 1) A calibrated Spectra-6 4-bit BMP matching the physical OpenPaper display
 * 2) A realistic E-Ink simulation PNG for the Web UI
 * 3) The exact pre-dithered original PNG for split comparison
 */
export async function processImageToSpectra6(
  inputBuffer: Buffer,
  options: Spectra6PipelineOptions
): Promise<Spectra6PipelineResult> {
  const baseSettings = resolveDitherSettings(options.ditherSettings);
  const { logicalWidth, logicalHeight, physicalRotation } = options;

  let pipeline = sharp(inputBuffer).rotate(); // honor EXIF orientation
  const meta = await pipeline.metadata();

  if (meta.width !== logicalWidth || meta.height !== logicalHeight) {
    pipeline = pipeline.resize(logicalWidth, logicalHeight, {
      fit: options.fit ?? "cover",
      position: "centre",
      background: { r: 255, g: 255, b: 255 },
    });
  }

  const rgbRaw = await pipeline.removeAlpha().raw().toBuffer();
  const rgbBytes = new Uint8Array(rgbRaw.buffer, rgbRaw.byteOffset, rgbRaw.byteLength);

  const settings = resolveEffectiveSettings(baseSettings, rgbBytes, logicalWidth, logicalHeight);

  const origPngBuffer = await sharp(rgbRaw, {
    raw: { width: logicalWidth, height: logicalHeight, channels: 3 },
  })
    .png({ compressionLevel: 6 })
    .toBuffer();

  const palette = getSpectra6Palette(settings.paletteMode, options.displayModel ?? "epd13");

  const whiteEntry = palette.find((p) => p.id === "white")!;
  const blackEntry = palette.find((p) => p.id === "black")!;
  const redEntry = palette.find((p) => p.id === "red")!;
  const blueEntry = palette.find((p) => p.id === "blue")!;
  const greenEntry = palette.find((p) => p.id === "green")!;
  const yellowEntry = palette.find((p) => p.id === "yellow")!;
  const snapPure = Boolean(settings.snapPureColors);
  const snappedByColorIdx = new Map<number, SpectraPaletteEntry>();
  for (const entry of palette) {
    snappedByColorIdx.set(entry.index, entry);
  }

  const preSnapMap = snapPure
    ? buildCrispUiSnapMap(rgbBytes, logicalWidth, logicalHeight, palette)
    : null;

  const adjustedRgb = prepareAdjustedRgb(
    rgbBytes,
    logicalWidth,
    logicalHeight,
    settings,
    palette
  );

  const textMask = settings.protectTextAndGraphics
    ? detectTextAndGraphicsMask(adjustedRgb, logicalWidth, logicalHeight)
    : null;

  const pLen = palette.length;
  const pR = new Float64Array(pLen);
  const pG = new Float64Array(pLen);
  const pB = new Float64Array(pLen);
  const pL = new Float64Array(pLen);
  const pA = new Float64Array(pLen);
  const pLabB = new Float64Array(pLen);
  const pSat = new Float64Array(pLen);
  const pHue = new Float64Array(pLen);
  const simR = new Uint8Array(pLen);
  const simG = new Uint8Array(pLen);
  const simB = new Uint8Array(pLen);
  const pIdxArr = new Uint8Array(pLen);
  const gamutColors: RgbTriplet[] = [];

  for (let i = 0; i < pLen; i++) {
    const entry = palette[i]!;
    pR[i] = entry.calibratedRgb[0];
    pG[i] = entry.calibratedRgb[1];
    pB[i] = entry.calibratedRgb[2];
    const [l, a, bCh] = rgbToLab(pR[i]!, pG[i]!, pB[i]!);
    pL[i] = l;
    pA[i] = a;
    pLabB[i] = bCh;
    pSat[i] = getRgbSaturation(pR[i]!, pG[i]!, pB[i]!);
    pHue[i] = getRgbHue(pR[i]!, pG[i]!, pB[i]!);
    simR[i] = entry.previewRgb[0];
    simG[i] = entry.previewRgb[1];
    simB[i] = entry.previewRgb[2];
    pIdxArr[i] = entry.index;
    gamutColors.push(entry.calibratedRgb);
  }

  const kernel =
    settings.algorithm === "nearest" || settings.algorithm === "blue-noise"
      ? null
      : DIFFUSION_KERNELS[settings.algorithm];
  const isBlueNoise = settings.algorithm === "blue-noise";

  const gamutProjector =
    settings.gamutProjection && (kernel !== null || isBlueNoise)
      ? createPaletteGamutProjector(gamutColors, logicalWidth * logicalHeight)
      : null;
  const projOut = new Float64Array(3);

  const totalPixels = logicalWidth * logicalHeight;
  const logicalIndices = new Uint8Array(totalPixels);
  const simRgb = new Uint8Array(totalPixels * 3);
  const errBuf = kernel ? new Float64Array(totalPixels * 3) : null;

  const taps = kernel?.taps ?? [];
  const tapCount = taps.length;
  const divisor = kernel?.divisor ?? 1;

  const colorMatching = settings.colorMatching;

  const pickBestPaletteIndex = (
    tr: number,
    tg: number,
    tb: number,
    srcSat: number,
    srcHue: number
  ): number => {
    let bestK = 0;
    let minDist = Infinity;

    if (colorMatching === "lab") {
      const [tl, ta, tbLab] = rgbToLab(tr, tg, tb);
      for (let k = 0; k < pLen; k++) {
        const d = labDistSq(tl, ta, tbLab, pL[k]!, pA[k]!, pLabB[k]!);
        if (d < minDist) {
          minDist = d;
          bestK = k;
        }
      }
      return bestK;
    }

    if (colorMatching === "chroma") {
      const hasHue = srcSat >= 0.12;
      const chromaPen = Math.min(330, srcSat * 1300);
      for (let k = 0; k < pLen; k++) {
        const dr = tr - pR[k]!;
        const dg = tg - pG[k]!;
        const db = tb - pB[k]!;
        let dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (pSat[k]! <= 0.12 && srcSat >= 0.12) {
          dist += chromaPen;
        }
        if (hasHue && pSat[k]! > 0.12) {
          const hd = Math.abs(srcHue - pHue[k]!) % 360;
          dist += Math.min(hd, 360 - hd) * 3;
        }
        if (dist < minDist) {
          minDist = dist;
          bestK = k;
        }
      }
      return bestK;
    }

    for (let k = 0; k < pLen; k++) {
      const d = redmeanDistSq(tr, tg, tb, pR[k]!, pG[k]!, pB[k]!);
      if (d < minDist) {
        minDist = d;
        bestK = k;
      }
    }
    return bestK;
  };

  for (let y = 0; y < logicalHeight; y++) {
    const reverse = Boolean(kernel && settings.serpentine && (y & 1) === 1);
    const xStart = reverse ? logicalWidth - 1 : 0;
    const xEnd = reverse ? -1 : logicalWidth;
    const xStep = reverse ? -1 : 1;
    const dir = reverse ? -1 : 1;

    for (let x = xStart; x !== xEnd; x += xStep) {
      const pIdx = y * logicalWidth + x;
      const cIdx = pIdx * 3;

      const rawR = rgbBytes[cIdx]!;
      const rawG = rgbBytes[cIdx + 1]!;
      const rawB = rgbBytes[cIdx + 2]!;

      const adjR = adjustedRgb[cIdx]!;
      const adjG = adjustedRgb[cIdx + 1]!;
      const adjB = adjustedRgb[cIdx + 2]!;

      let snappedEntry: SpectraPaletteEntry | null = null;
      const forcedIdx = preSnapMap ? preSnapMap[pIdx]! : -1;
      if (forcedIdx >= 0) {
        snappedEntry = snappedByColorIdx.get(forcedIdx) ?? null;
      } else if (rawR >= 249 && rawG >= 249 && rawB >= 249) {
        snappedEntry = whiteEntry;
      } else if (rawR <= 6 && rawG <= 6 && rawB <= 6) {
        snappedEntry = blackEntry;
      } else if (snapPure) {
        if (rawR >= 243 && rawG >= 243 && rawB >= 243) snappedEntry = whiteEntry;
        else if (rawR <= 12 && rawG <= 12 && rawB <= 12) snappedEntry = blackEntry;
        else if (rawR >= 243 && rawG <= 12 && rawB <= 12) snappedEntry = redEntry;
        else if (rawR <= 12 && rawG <= 12 && rawB >= 243) snappedEntry = blueEntry;
        else if (rawR <= 12 && rawG >= 243 && rawB <= 12) snappedEntry = greenEntry;
        else if (rawR >= 243 && rawG >= 243 && rawB <= 12) snappedEntry = yellowEntry;
      }

      const isProtectedText = snappedEntry === null && Boolean(textMask && textMask.mask[pIdx]);

      let chosenIdx: number;
      let tr: number;
      let tg: number;
      let tb: number;
      let pr: number;
      let pg: number;
      let pb: number;
      let suppressDiffusion = false;
      let targetR = adjR;
      let targetG = adjG;
      let targetB = adjB;

      if (snappedEntry) {
        chosenIdx = snappedEntry.index;
        tr = snappedEntry.calibratedRgb[0];
        tg = snappedEntry.calibratedRgb[1];
        tb = snappedEntry.calibratedRgb[2];
        pr = snappedEntry.previewRgb[0];
        pg = snappedEntry.previewRgb[1];
        pb = snappedEntry.previewRgb[2];
        suppressDiffusion = true;
      } else if (isProtectedText) {
        const srcSat = colorMatching === "chroma" ? getRgbSaturation(adjR, adjG, adjB) : 0;
        const srcHue = srcSat >= 0.12 ? getRgbHue(adjR, adjG, adjB) : 0;
        const bestK = pickBestPaletteIndex(adjR, adjG, adjB, srcSat, srcHue);
        chosenIdx = pIdxArr[bestK]!;
        tr = pR[bestK]!;
        tg = pG[bestK]!;
        tb = pB[bestK]!;
        pr = simR[bestK]!;
        pg = simG[bestK]!;
        pb = simB[bestK]!;
        suppressDiffusion = true;
      } else {
        if (gamutProjector) {
          gamutProjector(adjR, adjG, adjB, projOut, 0);
          targetR = projOut[0]!;
          targetG = projOut[1]!;
          targetB = projOut[2]!;
        }

        if (isBlueNoise) {
          const offset = (getBlueNoiseThreshold(x, y) - 0.5) * 92;
          targetR += offset;
          targetG += offset;
          targetB += offset;
        } else if (errBuf) {
          targetR += errBuf[cIdx]!;
          targetG += errBuf[cIdx + 1]!;
          targetB += errBuf[cIdx + 2]!;
        }

        const srcSat = colorMatching === "chroma" ? getRgbSaturation(adjR, adjG, adjB) : 0;
        const srcHue = srcSat >= 0.12 ? getRgbHue(adjR, adjG, adjB) : 0;
        const bestK = pickBestPaletteIndex(targetR, targetG, targetB, srcSat, srcHue);

        chosenIdx = pIdxArr[bestK]!;
        tr = pR[bestK]!;
        tg = pG[bestK]!;
        tb = pB[bestK]!;
        pr = simR[bestK]!;
        pg = simG[bestK]!;
        pb = simB[bestK]!;
      }

      logicalIndices[pIdx] = chosenIdx;
      simRgb[cIdx] = pr;
      simRgb[cIdx + 1] = pg;
      simRgb[cIdx + 2] = pb;

      if (errBuf && !suppressDiffusion) {
        const errR = Math.max(-160, Math.min(160, targetR - tr));
        const errG = Math.max(-160, Math.min(160, targetG - tg));
        const errB = Math.max(-160, Math.min(160, targetB - tb));

        for (let t = 0; t < tapCount; t++) {
          const tap = taps[t]!;
          const nx = x + tap.dx * dir;
          const ny = y + tap.dy;
          if (nx < 0 || nx >= logicalWidth || ny < 0 || ny >= logicalHeight) continue;
          const nIdx = (ny * logicalWidth + nx) * 3;
          const factor = tap.weight / divisor;
          errBuf[nIdx] = errBuf[nIdx]! + errR * factor;
          errBuf[nIdx + 1] = errBuf[nIdx + 1]! + errG * factor;
          errBuf[nIdx + 2] = errBuf[nIdx + 2]! + errB * factor;
        }
      }
    }
  }

  const simPngBuffer = await sharp(Buffer.from(simRgb), {
    raw: { width: logicalWidth, height: logicalHeight, channels: 3 },
  })
    .png({ compressionLevel: 6 })
    .toBuffer();

  const rotated = rotateColorIndices(
    logicalIndices,
    logicalWidth,
    logicalHeight,
    physicalRotation
  );
  const bmpBuffer = encode4BitBmp(rotated.data, rotated.width, rotated.height);
  const etag = crypto.createHash("sha256").update(bmpBuffer).digest("hex").slice(0, 16);

  return {
    logicalWidth,
    logicalHeight,
    physicalWidth: rotated.width,
    physicalHeight: rotated.height,
    logicalIndices,
    bmpBuffer,
    etag,
    simPngBuffer,
    origPngBuffer,
  };
}
