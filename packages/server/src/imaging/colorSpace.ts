import type { DitherSettings, SpectraPaletteEntry } from "@openpaper/shared";

// Precompute sRGB -> linear LUT over [0..255] at 0.25 step resolution (1021 entries)
const LUT_STEPS = 1020; // 255 * 4
const SRGB_TO_LINEAR_LUT = new Float32Array(LUT_STEPS + 1);
for (let i = 0; i <= LUT_STEPS; i++) {
  const srgb = i / LUT_STEPS;
  SRGB_TO_LINEAR_LUT[i] =
    srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

function srgbToLinearFast(byteVal: number): number {
  const c = byteVal < 0 ? 0 : byteVal > 255 ? 255 : byteVal;
  return SRGB_TO_LINEAR_LUT[Math.round(c * 4)]!;
}

function labF(t: number): number {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}

export function rgbToLab(
  r: number,
  g: number,
  b: number
): readonly [number, number, number] {
  const rl = srgbToLinearFast(r);
  const gl = srgbToLinearFast(g);
  const bl = srgbToLinearFast(b);

  // sRGB D65 -> XYZ (normalized to D65 reference white)
  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.072175) / 1.0;
  const z = (rl * 0.0193339 + gl * 0.119192 + bl * 0.9503041) / 1.08883;

  const fx = labF(x);
  const fy = labF(y);
  const fz = labF(z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function labToRgb(l: number, a: number, b: number): [number, number, number] {
  const fy = (l + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - b / 200;

  const xr = fx * fx * fx > 0.008856 ? fx * fx * fx : (fx - 16 / 116) / 7.787;
  const yr = l > 8 ? fy * fy * fy : l / 903.3;
  const zr = fz * fz * fz > 0.008856 ? fz * fz * fz : (fz - 16 / 116) / 7.787;

  const x = xr * 0.95047;
  const y = yr * 1.0;
  const z = zr * 1.08883;

  const linToSrgb = (v: number): number => {
    const c = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(Math.max(0, v), 1 / 2.4) - 0.055;
    return Math.max(0, Math.min(255, Math.round(c * 255)));
  };

  const rLin = x * 3.2404542 + y * -1.5371385 + z * -0.4985314;
  const gLin = x * -0.969266 + y * 1.8760108 + z * 0.041556;
  const bLin = x * 0.0556434 + y * -0.2040259 + z * 1.0572252;

  return [linToSrgb(rLin), linToSrgb(gLin), linToSrgb(bLin)];
}

export function labDistSq(
  l1: number,
  a1: number,
  b1: number,
  l2: number,
  a2: number,
  b2: number,
  wL = 1,
  wA = 1,
  wB = 1
): number {
  const dl = l1 - l2;
  const da = a1 - a2;
  const db = b1 - b2;
  return wL * dl * dl + wA * da * da + wB * db * db;
}

export function redmeanDistSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const rmean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return (
    (2 + rmean / 256) * dr * dr +
    4 * dg * dg +
    (2 + (255 - rmean) / 256) * db * db
  );
}

export function getRgbSaturation(r: number, g: number, b: number): number {
  const cr = r < 0 ? 0 : r > 255 ? 255 : r;
  const cg = g < 0 ? 0 : g > 255 ? 255 : g;
  const cb = b < 0 ? 0 : b > 255 ? 255 : b;
  const max = Math.max(cr, cg, cb) / 255;
  if (max <= 0) return 0;
  const min = Math.min(cr, cg, cb) / 255;
  return (max - min) / max;
}

export function getRgbHue(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta <= 1e-6) return 0;
  let hue: number;
  if (max === r) hue = 60 * (((g - b) / delta) % 6);
  else if (max === g) hue = 60 * ((b - r) / delta + 2);
  else hue = 60 * ((r - g) / delta + 4);
  return hue < 0 ? hue + 360 : hue;
}

/**
 * S-curve tone transfer function lifting midtone contrast while preserving highlights and shadows.
 */
export function applySCurveChannel(v01: number, strength: number): number {
  const x = Math.max(0, Math.min(1, v01));
  if (strength <= 0.01) return x;
  const s = (v: number) => 1 / (1 + Math.exp(-strength * (v - 0.5)));
  const minS = s(0);
  const maxS = s(1);
  return Math.max(0, Math.min(1, (s(x) - minS) / Math.max(1e-6, maxS - minS)));
}

/**
 * Applies exposure, S-curve or linear contrast, saturation, and LAB lightness range compression
 * into a clamped adjusted RGB byte buffer ready for spatial text detection and gamut projection.
 */
export function prepareAdjustedRgb(
  rgbBytes: Uint8Array,
  width: number,
  height: number,
  settings: DitherSettings,
  palette: ReadonlyArray<SpectraPaletteEntry>
): Uint8Array {
  const totalPixels = width * height;
  const adjusted = new Uint8Array(totalPixels * 3);

  let lowL = 0;
  let highL = 100;
  let palMinL = 0;
  let palMaxL = 100;
  let enableLabCompression = false;

  if (settings.dynamicRangeCompression) {
    let minL = 100;
    let maxL = 0;
    for (const p of palette) {
      const [pl] = rgbToLab(p.calibratedRgb[0], p.calibratedRgb[1], p.calibratedRgb[2]);
      if (pl < minL) minL = pl;
      if (pl > maxL) maxL = pl;
    }
    palMinL = minL;
    palMaxL = maxL;

    const lumas: number[] = [];
    const stride = Math.max(1, Math.floor(totalPixels / 12000));
    for (let p = 0; p < totalPixels; p += stride) {
      const i = p * 3;
      const [lVal] = rgbToLab(rgbBytes[i]!, rgbBytes[i + 1]!, rgbBytes[i + 2]!);
      lumas.push(lVal);
    }
    lumas.sort((a, b) => a - b);
    if (lumas.length > 20) {
      lowL = lumas[Math.floor(lumas.length * 0.004)]!;
      highL = lumas[Math.min(lumas.length - 1, Math.floor(lumas.length * 0.996))]!;
      if (highL - lowL > 14 && palMaxL - palMinL > 15) {
        enableLabCompression = true;
      }
    }
  }

  const srcLSpan = Math.max(1, highL - lowL);
  const exposureGain = Math.pow(2, settings.exposure * 1.4);
  const contrastFactor = 1 + settings.contrast * 1.6;
  const scurveStrength = Math.max(0.4, 2.2 + settings.contrast * 4.2);
  const saturationFactor = 1 + settings.saturation * 1.5;

  for (let p = 0; p < totalPixels; p++) {
    const i = p * 3;
    let r = rgbBytes[i]!;
    let g = rgbBytes[i + 1]!;
    let b = rgbBytes[i + 2]!;

    // Optional LAB lightness compression toward display's actual L* gamut
    if (enableLabCompression) {
      const [l, a, bCh] = rgbToLab(r, g, b);
      const stretched = ((l - lowL) / srcLSpan) * 100;
      const displayMapped = palMinL + (Math.max(0, Math.min(100, stretched)) / 100) * (palMaxL - palMinL);
      // Blend 45% display-range L mapping with 55% contrast-stretched L so whites retain clean tone separation
      const targetL = 0.55 * stretched + 0.45 * displayMapped;
      const [lr, lg, lb] = labToRgb(targetL, a, bCh);
      r = lr;
      g = lg;
      b = lb;
    }

    // Exposure
    r *= exposureGain;
    g *= exposureGain;
    b *= exposureGain;

    // Contrast (S-curve for photographic flow, linear for editorial text cards)
    if (settings.toneMappingMode === "scurve") {
      r = applySCurveChannel(r / 255, scurveStrength) * 255;
      g = applySCurveChannel(g / 255, scurveStrength) * 255;
      b = applySCurveChannel(b / 255, scurveStrength) * 255;
    } else {
      r = (r - 127.5) * contrastFactor + 127.5;
      g = (g - 127.5) * contrastFactor + 127.5;
      b = (b - 127.5) * contrastFactor + 127.5;
    }

    // Saturation around Rec.601 luminance
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    r = luma + (r - luma) * saturationFactor;
    g = luma + (g - luma) * saturationFactor;
    b = luma + (b - luma) * saturationFactor;

    adjusted[i] = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
    adjusted[i + 1] = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
    adjusted[i + 2] = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);
  }

  return adjusted;
}

/**
 * Deterministic tileable 64x64 Blue Noise threshold matrix in [0, 1).
 * Generated once via stratified low-discrepancy jitter + high-pass neighbor pair swaps
 * so fine posters and art prints get natural litho grain without worming patterns.
 */
const BN_SIZE = 64;
const BLUE_NOISE_MATRIX: Float32Array = (() => {
  const n = BN_SIZE * BN_SIZE;
  const ranks = new Int32Array(n);
  for (let i = 0; i < n; i++) ranks[i] = i;

  // Seeded deterministic permutation
  let seed = 0x51a7f391 >>> 0;
  const nextRand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    const tmp = ranks[i]!;
    ranks[i] = ranks[j]!;
    ranks[j] = tmp;
  }

  // Toroidal high-pass relaxation (local 3x3 neighborhood decorrelation sweeps)
  const localDiffEnergy = (idx: number): number => {
    const x = idx % BN_SIZE;
    const y = (idx / BN_SIZE) | 0;
    const val = ranks[idx]!;
    let score = 0;
    for (let dy = -2; dy <= 2; dy++) {
      const ny = (y + dy + BN_SIZE) & (BN_SIZE - 1);
      for (let dx = -2; dx <= 2; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = (x + dx + BN_SIZE) & (BN_SIZE - 1);
        const w = 1 / (dx * dx + dy * dy);
        const diff = (val - ranks[ny * BN_SIZE + nx]!) / n;
        score += w * Math.exp(-Math.abs(diff) * 14);
      }
    }
    return score;
  };

  for (let pass = 0; pass < n * 4; pass++) {
    const a = Math.floor(nextRand() * n);
    const b = Math.floor(nextRand() * n);
    if (a === b) continue;
    const before = localDiffEnergy(a) + localDiffEnergy(b);
    const tmp = ranks[a]!;
    ranks[a] = ranks[b]!;
    ranks[b] = tmp;
    const after = localDiffEnergy(a) + localDiffEnergy(b);
    if (after > before) {
      ranks[b] = ranks[a]!;
      ranks[a] = tmp;
    }
  }

  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = (ranks[i]! + 0.5) / n;
  }
  return out;
})();

export function getBlueNoiseThreshold(x: number, y: number): number {
  const bx = x & (BN_SIZE - 1);
  const by = y & (BN_SIZE - 1);
  return BLUE_NOISE_MATRIX[by * BN_SIZE + bx]!;
}
