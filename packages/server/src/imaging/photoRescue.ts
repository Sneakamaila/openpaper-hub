import sharp from "sharp";
import { labToRgb, rgbToLab } from "./colorSpace.js";
import type { TextGraphicsMaskResult } from "./textGraphicsMask.js";

export type PhotoDiagnosisKind =
  | "healthy"
  | "parchment-monochrome"
  | "low-contrast-color"
  | "underexposed-dark";

export interface PhotoRegionStats {
  sampleCount: number;
  lP01: number;
  lP05: number;
  lP50: number;
  lP95: number;
  lP99: number;
  lSpan: number;
  meanA: number;
  meanB: number;
  meanCast: number;
  stdA: number;
  stdB: number;
  chromaSpread: number;
  paperA: number;
  paperB: number;
  chromaP50: number;
  chromaP95: number;
  kind: PhotoDiagnosisKind;
}

export interface DitherQualityMetrics {
  photoPixelRatio: number;
  origContrastEnergy: number;
  edgeCorrelation: number;
  contrastRetention: number;
  yellowFloodRatio: number;
  sourceChromaP50: number;
  score: number;
  needsRescue: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function percentileSorted(arr: Float64Array, count: number, p01: number): number {
  if (count <= 0) return 0;
  const idx = Math.min(count - 1, Math.max(0, Math.floor(count * p01)));
  return arr[idx]!;
}

/**
 * Samples pixels (optionally restricted to `mask[p] === 1`) and characterizes lightness span,
 * ink black point, color cast, and chromaticity spread in CIELAB.
 */
export function analyzePhotoRegion(
  rgbBytes: Uint8Array,
  width: number,
  height: number,
  mask?: Uint8Array | null
): PhotoRegionStats {
  const totalPixels = width * height;
  if (totalPixels <= 0) {
    return {
      sampleCount: 0,
      lP01: 0,
      lP05: 0,
      lP50: 50,
      lP95: 100,
      lP99: 100,
      lSpan: 100,
      meanA: 0,
      meanB: 0,
      meanCast: 0,
      stdA: 0,
      stdB: 0,
      chromaSpread: 0,
      paperA: 0,
      paperB: 0,
      chromaP50: 0,
      chromaP95: 0,
      kind: "healthy",
    };
  }

  let activeCount = totalPixels;
  let interiorCount = 0;
  if (mask) {
    activeCount = 0;
    const row3 = 3 * width;
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      const inY = y >= 3 && y + 3 < height;
      for (let x = 0; x < width; x++) {
        const p = rowOff + x;
        if (mask[p] !== 1) continue;
        activeCount++;
        if (
          inY &&
          x >= 3 &&
          x + 3 < width &&
          mask[p - 3] === 1 &&
          mask[p + 3] === 1 &&
          mask[p - row3] === 1 &&
          mask[p + row3] === 1
        ) {
          interiorCount++;
        }
      }
    }
  }

  const useInterior = Boolean(mask && interiorCount >= 64);
  const sampleCountTarget = useInterior ? interiorCount : activeCount;
  const row3Check = 3 * width;

  if (sampleCountTarget < 16) {
    return {
      sampleCount: 0,
      lP01: 0,
      lP05: 0,
      lP50: 50,
      lP95: 100,
      lP99: 100,
      lSpan: 100,
      meanA: 0,
      meanB: 0,
      meanCast: 0,
      stdA: 0,
      stdB: 0,
      chromaSpread: 0,
      paperA: 0,
      paperB: 0,
      chromaP50: 0,
      chromaP95: 0,
      kind: "healthy",
    };
  }

  const maxSamples = 16_000;
  const stride = Math.max(1, Math.floor(sampleCountTarget / maxSamples));
  const cap = Math.min(sampleCountTarget, Math.ceil(sampleCountTarget / stride) + 4);
  const lArr = new Float64Array(cap);
  const aArr = new Float64Array(cap);
  const bArr = new Float64Array(cap);
  const cArr = new Float64Array(cap);

  let sampleCount = 0;
  let activeSeen = 0;
  let sumA = 0;
  let sumB = 0;

  for (let p = 0; p < totalPixels && sampleCount < cap; p++) {
    if (mask) {
      if (mask[p] !== 1) continue;
      if (useInterior) {
        const x = p % width;
        const y = (p / width) | 0;
        if (
          x < 3 ||
          x + 3 >= width ||
          y < 3 ||
          y + 3 >= height ||
          mask[p - 3] !== 1 ||
          mask[p + 3] !== 1 ||
          mask[p - row3Check] !== 1 ||
          mask[p + row3Check] !== 1
        ) {
          continue;
        }
      }
    }
    if (activeSeen++ % stride !== 0) continue;

    const i = p * 3;
    const [l, a, b] = rgbToLab(rgbBytes[i]!, rgbBytes[i + 1]!, rgbBytes[i + 2]!);
    lArr[sampleCount] = l;
    aArr[sampleCount] = a;
    bArr[sampleCount] = b;
    cArr[sampleCount] = Math.hypot(a, b);
    sumA += a;
    sumB += b;
    sampleCount++;
  }

  if (sampleCount < 16) {
    return {
      sampleCount,
      lP01: 0,
      lP05: 0,
      lP50: 50,
      lP95: 100,
      lP99: 100,
      lSpan: 100,
      meanA: 0,
      meanB: 0,
      meanCast: 0,
      stdA: 0,
      stdB: 0,
      chromaSpread: 0,
      paperA: 0,
      paperB: 0,
      chromaP50: 0,
      chromaP95: 0,
      kind: "healthy",
    };
  }

  const sortedL = lArr.subarray(0, sampleCount).slice().sort();
  const sortedC = cArr.subarray(0, sampleCount).slice().sort();

  const lP01 = percentileSorted(sortedL, sampleCount, 0.01);
  const lP05 = percentileSorted(sortedL, sampleCount, 0.05);
  const lP50 = percentileSorted(sortedL, sampleCount, 0.5);
  const lP95 = percentileSorted(sortedL, sampleCount, 0.95);
  const lP99 = percentileSorted(sortedL, sampleCount, 0.99);
  const lSpan = lP99 - lP01;

  const chromaP50 = percentileSorted(sortedC, sampleCount, 0.5);
  const chromaP95 = percentileSorted(sortedC, sampleCount, 0.95);

  const meanA = sumA / sampleCount;
  const meanB = sumB / sampleCount;
  const meanCast = Math.hypot(meanA, meanB);

  let varA = 0;
  let varB = 0;
  const paperFloorL = Math.max(lP50, lP95 - 12);
  let paperSumA = 0;
  let paperSumB = 0;
  let paperCount = 0;

  for (let s = 0; s < sampleCount; s++) {
    const da = aArr[s]! - meanA;
    const db = bArr[s]! - meanB;
    varA += da * da;
    varB += db * db;
    if (lArr[s]! >= paperFloorL) {
      paperSumA += aArr[s]!;
      paperSumB += bArr[s]!;
      paperCount++;
    }
  }

  const stdA = Math.sqrt(varA / sampleCount);
  const stdB = Math.sqrt(varB / sampleCount);
  const chromaSpread = Math.hypot(stdA, stdB);
  const paperA = paperCount > 0 ? paperSumA / paperCount : meanA;
  const paperB = paperCount > 0 ? paperSumB / paperCount : meanB;
  const paperChroma = Math.hypot(paperA, paperB);

  const isAlreadyNeutralCrispBw = meanCast < 6.5 && lP01 <= 22 && lSpan >= 65;

  let kind: PhotoDiagnosisKind = "healthy";
  if (lSpan >= 4) {
    if (
      chromaSpread < 12.5 &&
      paperChroma <= 38 &&
      chromaP50 <= 38 &&
      (meanCast >= 7.0 || lP01 > 28 || lSpan < 50) &&
      !isAlreadyNeutralCrispBw
    ) {
      kind = "parchment-monochrome";
    } else if (
      lSpan < 50 ||
      (lP01 > 26 && lSpan < 64) ||
      (lP50 > 74 && lP05 > 40)
    ) {
      kind = "low-contrast-color";
    } else if (lP95 < 42 && lP50 < 22 && lSpan < 34) {
      kind = "underexposed-dark";
    }
  }

  return {
    sampleCount,
    lP01,
    lP05,
    lP50,
    lP95,
    lP99,
    lSpan,
    meanA,
    meanB,
    meanCast,
    stdA,
    stdB,
    chromaSpread,
    paperA,
    paperB,
    chromaP50,
    chromaP95,
    kind,
  };
}

/** Returns true for genuine B&W, copperplate, pencil, or paper-neutralized monochrome regions. */
export function isAchromaticPhotoRegion(stats: PhotoRegionStats): boolean {
  return stats.chromaSpread < 8.5 && stats.meanCast < 8.5;
}

/** Marks neutral low-chroma pixels (`C* < 16`) inside `photoMask` for clean 2-ink B&W dithering. */
export function buildMonochromePixelMask(
  rgbBytes: Uint8Array,
  width: number,
  height: number,
  photoMask?: Uint8Array | null
): Uint8Array {
  const total = width * height;
  const mono = new Uint8Array(total);
  for (let p = 0; p < total; p++) {
    if (photoMask && photoMask[p] !== 1) continue;
    const c = p * 3;
    const [, a, b] = rgbToLab(rgbBytes[c]!, rgbBytes[c + 1]!, rgbBytes[c + 2]!);
    if (Math.hypot(a, b) < 16) {
      mono[p] = 1;
    }
  }
  return mono;
}

/**
 * Separable 5-tap (radius 2) region-masked box blur + unsharp boost on lightness L*.
 * Restricting neighbor averages inside `mask` stops white HTML card margins from haloing.
 */
function sharpenLightnessRegion(
  lPlane: Float32Array,
  width: number,
  height: number,
  amount: number,
  mask?: Uint8Array | null
): void {
  if (amount <= 0.01) return;
  const total = width * height;
  const horiz = new Float32Array(total);
  const blurred = new Float32Array(total);

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const p = rowOff + x;
      if (mask && mask[p] !== 1) continue;
      let sum = 0;
      let cnt = 0;
      const x0 = Math.max(0, x - 2);
      const x1 = Math.min(width - 1, x + 2);
      for (let nx = x0; nx <= x1; nx++) {
        const np = rowOff + nx;
        if (mask && mask[np] !== 1) continue;
        sum += lPlane[np]!;
        cnt++;
      }
      horiz[p] = cnt > 0 ? sum / cnt : lPlane[p]!;
    }
  }

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - 2);
    const y1 = Math.min(height - 1, y + 2);
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const p = rowOff + x;
      if (mask && mask[p] !== 1) continue;
      let sum = 0;
      let cnt = 0;
      for (let ny = y0; ny <= y1; ny++) {
        const np = ny * width + x;
        if (mask && mask[np] !== 1) continue;
        sum += horiz[np]!;
        cnt++;
      }
      blurred[p] = cnt > 0 ? sum / cnt : horiz[p]!;
    }
  }

  for (let p = 0; p < total; p++) {
    if (mask && mask[p] !== 1) continue;
    const orig = lPlane[p]!;
    lPlane[p] = clamp(orig + amount * (orig - blurred[p]!), 0, 100);
  }
}

/**
 * Repairs washed-out, sepia/parchment-tinted, low-contrast, or underexposed regions in-place
 * while keeping crisp colored inks (like rubricated reds/blues on manuscripts) intact.
 */
export function rescuePhotoRgbInPlace(
  rgbBytes: Uint8Array,
  width: number,
  height: number,
  stats: PhotoRegionStats,
  mask?: Uint8Array | null,
  forceGentleRescue = false
): { applied: boolean; reason: string | null } {
  const effectiveKind: PhotoDiagnosisKind =
    stats.kind !== "healthy"
      ? stats.kind
      : forceGentleRescue
        ? stats.chromaSpread < 15 && stats.chromaP50 < 34
          ? "parchment-monochrome"
          : "low-contrast-color"
        : "healthy";

  if (effectiveKind === "healthy" || stats.lSpan < 4) {
    return { applied: false, reason: null };
  }

  const totalPixels = width * height;
  const lPlane = new Float32Array(totalPixels);
  const aPlane = new Float32Array(totalPixels);
  const bPlane = new Float32Array(totalPixels);

  if (effectiveKind === "parchment-monochrome") {
    const cell = Math.max(20, Math.min(40, Math.round(Math.min(width, height) / 14)));
    const gW = Math.max(1, Math.ceil(width / cell));
    const gH = Math.max(1, Math.ceil(height / cell));
    const buckets: number[][] = Array.from({ length: gW * gH }, () => []);

    for (let y = 0; y < height; y++) {
      const cy = Math.min(gH - 1, Math.floor(y / cell));
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        const p = rowOff + x;
        if (mask && mask[p] !== 1) continue;
        const i = p * 3;
        const [l, a, b] = rgbToLab(rgbBytes[i]!, rgbBytes[i + 1]!, rgbBytes[i + 2]!);
        lPlane[p] = l;

        // Paper-cast neutralization with selective accent color preservation
        // Aged sepia ink shadows typically stay below resChroma ~ 20; true colored pigments are >= 34
        let na = a - stats.paperA * 0.92;
        let nb = b - stats.paperB * 0.92;
        const resChroma = Math.hypot(na, nb);
        let chromaScale: number;
        if (resChroma <= 20) {
          chromaScale = 0.05;
        } else if (resChroma < 34) {
          chromaScale = 0.05 + ((resChroma - 20) / 14) * (0.85 - 0.05);
        } else {
          chromaScale = 0.92;
        }
        aPlane[p] = na * chromaScale;
        bPlane[p] = nb * chromaScale;

        const cx = Math.min(gW - 1, Math.floor(x / cell));
        buckets[cy * gW + cx]!.push(l);
      }
    }

    // Coarse-grid 85th-percentile local blank parchment envelope + 3x3 smoothing
    const rawEnv = new Float32Array(gW * gH);
    const envActive = new Uint8Array(gW * gH);
    for (let c = 0; c < gW * gH; c++) {
      const b = buckets[c]!;
      if (b.length >= 16) {
        b.sort((u, v) => u - v);
        rawEnv[c] = b[Math.min(b.length - 1, Math.floor(b.length * 0.85))]!;
        envActive[c] = 1;
      }
    }

    const smoothEnv = new Float32Array(gW * gH);
    for (let cy = 0; cy < gH; cy++) {
      for (let cx = 0; cx < gW; cx++) {
        let sum = 0;
        let wt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= gH) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx;
            if (nx < 0 || nx >= gW) continue;
            const nc = ny * gW + nx;
            if (!envActive[nc]) continue;
            const w = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1;
            sum += rawEnv[nc]! * w;
            wt += w;
          }
        }
        smoothEnv[cy * gW + cx] = wt > 0 ? sum / wt : stats.lP95;
      }
    }

    const inkDepth = new Float32Array(totalPixels);
    const posDepths: number[] = [];

    for (let y = 0; y < height; y++) {
      const gy = clamp((y + 0.5) / cell - 0.5, 0, Math.max(0, gH - 1));
      const y0 = Math.floor(gy);
      const y1 = Math.min(gH - 1, y0 + 1);
      const fy = gy - y0;
      const rowOff = y * width;

      for (let x = 0; x < width; x++) {
        const p = rowOff + x;
        if (mask && mask[p] !== 1) continue;
        const gx = clamp((x + 0.5) / cell - 0.5, 0, Math.max(0, gW - 1));
        const x0 = Math.floor(gx);
        const x1 = Math.min(gW - 1, x0 + 1);
        const fx = gx - x0;

        const v00 = smoothEnv[y0 * gW + x0]!;
        const v10 = smoothEnv[y0 * gW + x1]!;
        const v01 = smoothEnv[y1 * gW + x0]!;
        const v11 = smoothEnv[y1 * gW + x1]!;
        const localPaperL =
          (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;

        const depth = Math.max(0, localPaperL - lPlane[p]!);
        inkDepth[p] = depth;
        if (depth > 0.5) posDepths.push(depth);
      }
    }

    let maxInkDepth = Math.max(10, stats.lSpan * 0.65);
    if (posDepths.length >= 16) {
      posDepths.sort((u, v) => u - v);
      const p98 = posDepths[Math.min(posDepths.length - 1, Math.floor(posDepths.length * 0.98))]!;
      maxInkDepth = Math.max(10, p98);
    }
    const invInkSpan = 1 / Math.max(8, maxInkDepth - 1.5);

    for (let p = 0; p < totalPixels; p++) {
      if (mask && mask[p] !== 1) continue;
      const normInk = clamp((inkDepth[p]! - 1.5) * invInkSpan, 0, 1);
      lPlane[p] = clamp(98 - Math.pow(normInk, 0.82) * 90, 6, 99);
    }

    sharpenLightnessRegion(lPlane, width, height, 0.45, mask);
  } else if (effectiveKind === "low-contrast-color") {
    const srcSpan = Math.max(10, stats.lP99 - stats.lP01);
    const invSpan = 1 / srcSpan;

    for (let p = 0; p < totalPixels; p++) {
      if (mask && mask[p] !== 1) continue;
      const i = p * 3;
      const [l, a, b] = rgbToLab(rgbBytes[i]!, rgbBytes[i + 1]!, rgbBytes[i + 2]!);
      const stretched = 8 + clamp((l - stats.lP01) * invSpan, 0, 1) * 88;
      lPlane[p] = 0.7 * stretched + 0.3 * l;
      aPlane[p] = a;
      bPlane[p] = b;
    }

    sharpenLightnessRegion(lPlane, width, height, 0.3, mask);
  } else {
    // underexposed-dark
    const srcSpan = Math.max(20, stats.lP99 - stats.lP01);
    const invSpan = 1 / srcSpan;

    for (let p = 0; p < totalPixels; p++) {
      if (mask && mask[p] !== 1) continue;
      const i = p * 3;
      const [l, a, b] = rgbToLab(rgbBytes[i]!, rgbBytes[i + 1]!, rgbBytes[i + 2]!);
      const lifted = 100 * Math.pow(clamp((l - stats.lP01) * invSpan, 0, 1), 0.72);
      lPlane[p] = 0.65 * lifted + 0.35 * l;
      aPlane[p] = a;
      bPlane[p] = b;
    }
  }

  for (let p = 0; p < totalPixels; p++) {
    if (mask && mask[p] !== 1) continue;
    const [nr, ng, nbRgb] = labToRgb(lPlane[p]!, aPlane[p]!, bPlane[p]!);
    const i = p * 3;
    rgbBytes[i] = nr;
    rgbBytes[i + 1] = ng;
    rgbBytes[i + 2] = nbRgb;
  }

  return { applied: true, reason: effectiveKind };
}

/**
 * Decodes an embedded photo buffer, diagnoses archival parchment/low-contrast issues, and
 * repairs it cleanly before embedding into HTML cards (Wikipedia, Newspaper, Animal, Plex).
 */
export async function analyzeAndRescueImageBuffer(rawBuffer: Buffer): Promise<{
  buffer: Buffer;
  stats: PhotoRegionStats;
  rescued: boolean;
}> {
  const { data, info } = await sharp(rawBuffer)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rgbBytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const stats = analyzePhotoRegion(rgbBytes, info.width, info.height);
  if (stats.kind === "healthy") {
    return { buffer: rawBuffer, stats, rescued: false };
  }

  const res = rescuePhotoRgbInPlace(rgbBytes, info.width, info.height, stats);
  if (!res.applied) {
    return { buffer: rawBuffer, stats, rescued: false };
  }

  const encoded = await sharp(rgbBytes, {
    raw: { width: info.width, height: info.height, channels: 3 },
  })
    .png({ compressionLevel: 5 })
    .toBuffer();

  return { buffer: encoded, stats, rescued: true };
}

function isPureUiPixel(r: number, g: number, b: number): boolean {
  if (r >= 248 && g >= 248 && b >= 248) return true;
  if (r <= 8 && g <= 8 && b <= 8) return true;
  if (r >= 246 && g <= 10 && b <= 10) return true;
  if (r <= 10 && g <= 10 && b >= 246) return true;
  if (r <= 10 && g >= 246 && b <= 10) return true;
  if (r >= 246 && g >= 246 && b <= 10) return true;
  return false;
}

function isUiProtectedPixel(
  r: number,
  g: number,
  b: number,
  p: number,
  preSnapMap?: Int8Array | null,
  textMask?: TextGraphicsMaskResult | null
): boolean {
  if (preSnapMap && preSnapMap[p]! >= 0) return true;
  if (textMask && textMask.mask[p] === 1) {
    const spread = Math.max(r, g, b) - Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    if (spread <= 14 || maxC <= 55) return true;
  }
  return false;
}

/**
 * Identifies embedded or full-bleed continuous-tone photo regions on mixed HTML/photo frames
 * using 8x8 block activity and connected-component area filtering (>= 1.5% of frame).
 */
export function buildPhotoRegionMask(
  rgbBytes: Uint8Array,
  width: number,
  height: number,
  preSnapMap?: Int8Array | null,
  textMask?: TextGraphicsMaskResult | null
): Uint8Array {
  const totalPixels = width * height;
  const mask = new Uint8Array(totalPixels);
  if (totalPixels <= 0) return mask;

  const cellSize = 8;
  const cols = Math.ceil(width / cellSize);
  const rows = Math.ceil(height / cellSize);
  const totalCells = cols * rows;
  const cellActive = new Uint8Array(totalCells);

  for (let cy = 0; cy < rows; cy++) {
    const y0 = cy * cellSize;
    const y1 = Math.min(height, y0 + cellSize);
    for (let cx = 0; cx < cols; cx++) {
      const x0 = cx * cellSize;
      const x1 = Math.min(width, x0 + cellSize);
      let cellPixels = 0;
      let nonUiPixels = 0;

      for (let y = y0; y < y1; y++) {
        const rowOff = y * width;
        for (let x = x0; x < x1; x++) {
          cellPixels++;
          const p = rowOff + x;
          const i = p * 3;
          const r = rgbBytes[i]!;
          const g = rgbBytes[i + 1]!;
          const b = rgbBytes[i + 2]!;
          if (isUiProtectedPixel(r, g, b, p, preSnapMap, textMask)) {
            continue;
          }
          if (!isPureUiPixel(r, g, b)) {
            nonUiPixels++;
          }
        }
      }

      if (cellPixels > 0 && nonUiPixels / cellPixels >= 0.5) {
        cellActive[cy * cols + cx] = 1;
      }
    }
  }

  // 4-connected components over active blocks; drop small typography/badge fragments < 1.5%
  const minCells = Math.max(12, Math.round(totalCells * 0.015));
  const visited = new Uint8Array(totalCells);
  const keptCells = new Uint8Array(totalCells);
  const queue = new Int32Array(totalCells);

  for (let c = 0; c < totalCells; c++) {
    if (!cellActive[c] || visited[c]) continue;
    let head = 0;
    let tail = 1;
    queue[0] = c;
    visited[c] = 1;

    while (head < tail) {
      const cur = queue[head++]!;
      const cx = cur % cols;
      const cy = (cur / cols) | 0;

      const tryPush = (nc: number) => {
        if (!visited[nc] && cellActive[nc]) {
          visited[nc] = 1;
          queue[tail++] = nc;
        }
      };
      if (cx > 0) tryPush(cur - 1);
      if (cx + 1 < cols) tryPush(cur + 1);
      if (cy > 0) tryPush(cur - cols);
      if (cy + 1 < rows) tryPush(cur + cols);
    }

    if (tail >= minCells) {
      for (let k = 0; k < tail; k++) {
        keptCells[queue[k]!] = 1;
      }
    }
  }

  // Fill single-cell interior gaps (e.g. bright specular highlights inside a photo)
  const finalCells = keptCells.slice();
  for (let cy = 1; cy < rows - 1; cy++) {
    for (let cx = 1; cx < cols - 1; cx++) {
      const idx = cy * cols + cx;
      if (keptCells[idx]) continue;
      if (
        keptCells[idx - 1] &&
        keptCells[idx + 1] &&
        keptCells[idx - cols] &&
        keptCells[idx + cols]
      ) {
        finalCells[idx] = 1;
      }
    }
  }

  for (let cy = 0; cy < rows; cy++) {
    const y0 = cy * cellSize;
    const y1 = Math.min(height, y0 + cellSize);
    for (let cx = 0; cx < cols; cx++) {
      if (!finalCells[cy * cols + cx]) continue;
      const x0 = cx * cellSize;
      const x1 = Math.min(width, x0 + cellSize);
      for (let y = y0; y < y1; y++) {
        const rowOff = y * width;
        for (let x = x0; x < x1; x++) {
          const p = rowOff + x;
          const i = p * 3;
          if (
            isUiProtectedPixel(
              rgbBytes[i]!,
              rgbBytes[i + 1]!,
              rgbBytes[i + 2]!,
              p,
              preSnapMap,
              textMask
            )
          ) {
            continue;
          }
          mask[p] = 1;
        }
      }
    }
  }

  return mask;
}

/**
 * Stage 3 post-dither Quality Gate: box-averages original and simulated panel L* onto a coarse
 * viewing-distance grid (~120px width) to measure true structural contrast survival vs yellow flood.
 */
export function evaluateDitherQuality(
  origRgb: Uint8Array,
  simRgb: Uint8Array,
  logicalIndices: Uint8Array,
  width: number,
  height: number,
  photoMask: Uint8Array,
  sourceChromaP50: number
): DitherQualityMetrics {
  const totalPixels = width * height;
  if (totalPixels <= 0) {
    return {
      photoPixelRatio: 0,
      origContrastEnergy: 0,
      edgeCorrelation: 1,
      contrastRetention: 1,
      yellowFloodRatio: 0,
      sourceChromaP50,
      score: 1,
      needsRescue: false,
    };
  }

  const gridW = Math.min(120, width);
  const gridH = Math.max(12, Math.round(height * (gridW / width)));
  const cellCount = gridW * gridH;

  const cellTotal = new Int32Array(cellCount);
  const cellPhoto = new Int32Array(cellCount);
  const sumOrigL = new Float64Array(cellCount);
  const sumSimL = new Float64Array(cellCount);

  let photoPixels = 0;
  let yellowOnPhoto = 0;

  for (let y = 0; y < height; y++) {
    const gy = Math.min(gridH - 1, Math.floor((y * gridH) / height));
    const gRow = gy * gridW;
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const gx = Math.min(gridW - 1, Math.floor((x * gridW) / width));
      const gIdx = gRow + gx;
      const p = rowOff + x;
      const cIdx = p * 3;

      cellTotal[gIdx]!++;
      if (photoMask[p] === 1) {
        photoPixels++;
        cellPhoto[gIdx]!++;
        if (logicalIndices[p] === 5) yellowOnPhoto++;
      }

      const [ol] = rgbToLab(origRgb[cIdx]!, origRgb[cIdx + 1]!, origRgb[cIdx + 2]!);
      const [sl] = rgbToLab(simRgb[cIdx]!, simRgb[cIdx + 1]!, simRgb[cIdx + 2]!);
      sumOrigL[gIdx] = sumOrigL[gIdx]! + ol;
      sumSimL[gIdx] = sumSimL[gIdx]! + sl;
    }
  }

  const photoPixelRatio = photoPixels / totalPixels;
  const yellowFloodRatio = photoPixels > 0 ? yellowOnPhoto / photoPixels : 0;

  if (photoPixelRatio < 0.015) {
    return {
      photoPixelRatio,
      origContrastEnergy: 0,
      edgeCorrelation: 1,
      contrastRetention: 1,
      yellowFloodRatio,
      sourceChromaP50,
      score: 1,
      needsRescue: false,
    };
  }

  const meanOrig = new Float64Array(cellCount);
  const meanSim = new Float64Array(cellCount);
  const activeCell = new Uint8Array(cellCount);

  for (let g = 0; g < cellCount; g++) {
    const cnt = cellTotal[g]!;
    if (cnt > 0) {
      meanOrig[g] = sumOrigL[g]! / cnt;
      meanSim[g] = sumSimL[g]! / cnt;
      if (cellPhoto[g]! / cnt >= 0.5) activeCell[g] = 1;
    }
  }

  const origGrads: number[] = [];
  const simGrads: number[] = [];
  let sumOrigGrad = 0;
  let sumSimGrad = 0;

  for (let gy = 0; gy < gridH - 1; gy++) {
    for (let gx = 0; gx < gridW - 1; gx++) {
      const idx = gy * gridW + gx;
      if (!activeCell[idx] || !activeCell[idx + 1] || !activeCell[idx + gridW]) continue;

      const og = Math.hypot(
        meanOrig[idx + 1]! - meanOrig[idx]!,
        meanOrig[idx + gridW]! - meanOrig[idx]!
      );
      const sg = Math.hypot(
        meanSim[idx + 1]! - meanSim[idx]!,
        meanSim[idx + gridW]! - meanSim[idx]!
      );
      origGrads.push(og);
      simGrads.push(sg);
      sumOrigGrad += og;
      sumSimGrad += sg;
    }
  }

  const n = origGrads.length;
  if (n < 8) {
    return {
      photoPixelRatio,
      origContrastEnergy: 0,
      edgeCorrelation: 1,
      contrastRetention: 1,
      yellowFloodRatio,
      sourceChromaP50,
      score: 1,
      needsRescue: false,
    };
  }

  const origContrastEnergy = sumOrigGrad / n;
  const meanSimGrad = sumSimGrad / n;
  const contrastRetention = meanSimGrad / Math.max(0.5, origContrastEnergy);

  let cov = 0;
  let varO = 0;
  let varS = 0;
  for (let i = 0; i < n; i++) {
    const doVal = origGrads[i]! - origContrastEnergy;
    const dsVal = simGrads[i]! - meanSimGrad;
    cov += doVal * dsVal;
    varO += doVal * doVal;
    varS += dsVal * dsVal;
  }

  const denom = Math.sqrt(varO * varS);
  const edgeCorrelation = denom > 1e-6 ? clamp(cov / denom, -1, 1) : 1;

  const yellowPenalty =
    sourceChromaP50 < 32 ? Math.max(0, yellowFloodRatio - 0.25) * 0.8 : 0;
  const score =
    0.65 * Math.max(0, edgeCorrelation) +
    0.35 * Math.min(1.2, contrastRetention) -
    yellowPenalty;

  const needsRescue =
    photoPixelRatio >= 0.015 &&
    origContrastEnergy >= 1.5 &&
    (edgeCorrelation < 0.58 ||
      contrastRetention < 0.45 ||
      (yellowFloodRatio > 0.32 && sourceChromaP50 < 32));

  return {
    photoPixelRatio,
    origContrastEnergy,
    edgeCorrelation,
    contrastRetention,
    yellowFloodRatio,
    sourceChromaP50,
    score,
    needsRescue,
  };
}
