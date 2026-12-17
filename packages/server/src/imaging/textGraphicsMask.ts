/**
 * Conservative spatial layout detector for text & graphics protection, inspired by
 * paperlesspaper/epdoptimize `protectTextAndGraphics` (Apache-2.0).
 *
 * Detects flat interior regions bounded by high-contrast crisp edges plus adjacent
 * antialiased strokes (small text glyphs, UI lines, QR modules, badges), allowing those
 * pixels to be directly quantized without introducing error-diffusion speckles into typography
 * while leaving continuous-tone photos completely dithered.
 */

export interface TextGraphicsMaskOptions {
  colorTolerance?: number;
  edgeContrast?: number;
  minRegionPixels?: number;
}

export interface TextGraphicsMaskResult {
  mask: Uint8Array;
  protectedPixels: number;
  regionCount: number;
}

export function detectTextAndGraphicsMask(
  rgbBytes: Uint8Array,
  width: number,
  height: number,
  options: TextGraphicsMaskOptions = {}
): TextGraphicsMaskResult {
  const count = width * height;
  const mask = new Uint8Array(count);
  if (count <= 0) {
    return { mask, protectedPixels: 0, regionCount: 0 };
  }

  const tol = options.colorTolerance ?? 6;
  const contrast = options.edgeContrast ?? 44;
  const minPixels = options.minRegionPixels ?? 10;

  const labels = new Int32Array(count);
  const queue = new Int32Array(count);
  let label = 0;
  let regionCount = 0;
  let protectedPixels = 0;

  // Large uniform background mask used later to rescue tiny thin font strokes & punctuation
  const flatBgMask = new Uint8Array(count);

  for (let seed = 0; seed < count; seed++) {
    if (labels[seed]) continue;
    label++;

    const sr = rgbBytes[seed * 3]!;
    const sg = rgbBytes[seed * 3 + 1]!;
    const sb = rgbBytes[seed * 3 + 2]!;

    let head = 0;
    let tail = 1;
    queue[0] = seed;
    labels[seed] = label;

    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let sumSq = 0;

    const visit = (p: number) => {
      if (labels[p]) return;
      const i = p * 3;
      if (
        Math.abs(rgbBytes[i]! - sr) > tol ||
        Math.abs(rgbBytes[i + 1]! - sg) > tol ||
        Math.abs(rgbBytes[i + 2]! - sb) > tol
      ) {
        return;
      }
      labels[p] = label;
      queue[tail++] = p;
    };

    while (head < tail) {
      const p = queue[head++]!;
      const x = p % width;
      const y = (p / width) | 0;
      const i = p * 3;
      const r = rgbBytes[i]!;
      const g = rgbBytes[i + 1]!;
      const b = rgbBytes[i + 2]!;
      sumR += r;
      sumG += g;
      sumB += b;
      sumSq += r * r + g * g + b * b;

      if (x > 0) visit(p - 1);
      if (x + 1 < width) visit(p + 1);
      if (y > 0) visit(p - width);
      if (y + 1 < height) visit(p + width);
    }

    if (tail < minPixels) continue;

    const mr = sumR / tail;
    const mg = sumG / tail;
    const mb = sumB / tail;
    const variance = Math.max(0, (sumSq / tail - mr * mr - mg * mg - mb * mb) / 3);
    if (variance > Math.max(2, tol * tol * 0.25)) continue;

    // Require sharp boundary edges on connected flat region
    let boundary = 0;
    let sharpBoundary = 0;
    for (let j = 0; j < tail; j++) {
      const p = queue[j]!;
      const x = p % width;
      const y = (p / width) | 0;
      const i = p * 3;
      const pr = rgbBytes[i]!;
      const pg = rgbBytes[i + 1]!;
      const pb = rgbBytes[i + 2]!;

      let isBound = false;
      let hasSharp = false;
      const checkN = (np: number) => {
        if (labels[np] === label) return;
        isBound = true;
        const ni = np * 3;
        if (
          Math.abs(pr - rgbBytes[ni]!) >= contrast ||
          Math.abs(pg - rgbBytes[ni + 1]!) >= contrast ||
          Math.abs(pb - rgbBytes[ni + 2]!) >= contrast
        ) {
          hasSharp = true;
        }
      };

      if (x > 0) checkN(p - 1);
      if (x + 1 < width) checkN(p + 1);
      if (y > 0) checkN(p - width);
      if (y + 1 < height) checkN(p + width);

      if (isBound) {
        boundary++;
        if (hasSharp) sharpBoundary++;
      }
    }

    const isHugeCardBg = tail >= count * 0.08;
    const boundarySharpRatio = boundary > 0 ? sharpBoundary / boundary : 0;
    if (boundarySharpRatio < 0.45 && !isHugeCardBg) continue;

    regionCount++;
    for (let j = 0; j < tail; j++) {
      const p = queue[j]!;
      if (!mask[p]) {
        mask[p] = 1;
        protectedPixels++;
      }
      if (isHugeCardBg || tail >= 250) {
        flatBgMask[p] = 1;
      }
    }
  }

  // Pass 2: Rescue narrow typographic strokes, punctuation & antialiased text halos
  // sitting immediately next to accepted flat UI/paper backgrounds (within 2 pixels).
  if (protectedPixels > 0) {
    const rescued: number[] = [];
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const p = row + x;
        if (mask[p]) continue;

        let touchesFlatBg = false;
        let bgR = 0;
        let bgG = 0;
        let bgB = 0;
        for (let dy = -2; dy <= 2 && !touchesFlatBg; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          const nrow = ny * width;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            const np = nrow + nx;
            if (flatBgMask[np]) {
              touchesFlatBg = true;
              bgR = rgbBytes[np * 3]!;
              bgG = rgbBytes[np * 3 + 1]!;
              bgB = rgbBytes[np * 3 + 2]!;
              break;
            }
          }
        }
        if (!touchesFlatBg) continue;

        const i = p * 3;
        const maxDiff = Math.max(
          Math.abs(rgbBytes[i]! - bgR),
          Math.abs(rgbBytes[i + 1]! - bgG),
          Math.abs(rgbBytes[i + 2]! - bgB)
        );
        if (maxDiff >= 38) {
          rescued.push(p);
        }
      }
    }

    for (const p of rescued) {
      mask[p] = 1;
      protectedPixels++;
    }
  }

  return { mask, protectedPixels, regionCount };
}

export type AutoImageClass = "graphic-text" | "mixed-editorial" | "photo-art";

/**
 * Classifies rendered input imagery for the `"auto"` dithering preset, matching
 * `epdoptimize`'s automatic processing heuristics.
 */
export function classifyImageForAutoPreset(
  rgbBytes: Uint8Array,
  width: number,
  height: number
): AutoImageClass {
  const stepX = Math.max(1, Math.floor(width / 96));
  const stepY = Math.max(1, Math.floor(height / 128));
  const buckets = new Set<number>();
  let samples = 0;
  let flatPairs = 0;
  let sharpEdges = 0;

  for (let y = 0; y < height - 1; y += stepY) {
    for (let x = 0; x < width - 1; x += stepX) {
      const i = (y * width + x) * 3;
      const r = rgbBytes[i]!;
      const g = rgbBytes[i + 1]!;
      const b = rgbBytes[i + 2]!;

      const right = i + 3;
      const dr = Math.abs(r - rgbBytes[right]!);
      const dg = Math.abs(g - rgbBytes[right + 1]!);
      const db = Math.abs(b - rgbBytes[right + 2]!);
      const diffRight = Math.max(dr, dg, db);

      const down = i + width * 3;
      const diffDown = Math.max(
        Math.abs(r - rgbBytes[down]!),
        Math.abs(g - rgbBytes[down + 1]!),
        Math.abs(b - rgbBytes[down + 2]!)
      );

      const maxDiff = Math.max(diffRight, diffDown);
      if (maxDiff <= 3) flatPairs++;
      if (maxDiff >= 48) sharpEdges++;

      buckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
      samples++;
    }
  }

  if (samples === 0) return "photo-art";
  const flatRatio = flatPairs / samples;
  const edgeRatio = sharpEdges / samples;

  if (flatRatio >= 0.72 && buckets.size <= 48) {
    return "graphic-text";
  }
  if (flatRatio >= 0.42 && edgeRatio >= 0.04) {
    return "mixed-editorial";
  }
  return "photo-art";
}
