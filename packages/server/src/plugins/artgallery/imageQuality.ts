import sharp from "sharp";

export interface ArtworkQualityInput {
  title?: string;
  medium?: string;
  objectType?: string;
  classification?: string;
  tags?: string[];
  userSearchQuery?: string;
}

const BLOCKED_METADATA_TERMS = [
  "miniature",
  "portrait miniature",
  "ivory",
  "enamel",
  "cameo",
  "medallion",
  "locket",
  "snuffbox",
  "brooch",
  "vase",
  "urn",
  "jug",
  "pitcher",
  "bowl",
  "plate",
  "dish",
  "coin",
  "medal",
  "seal",
  "spoon",
  "chair",
  "cabinet",
  "commode",
  "clock",
  "carpet",
  "tapestry",
  "picture frame",
  "empty frame",
  "frame only",
  "frame mockup",
  "mockup",
  "clipart",
  "sticker",
  "transparent png",
  "isolated on white",
  "vector icon",
  "icon set",
  "template",
  "dress",
  "costume",
  "garment",
  "tombstone",
  "gravestone",
] as const;

const BLOCKED_TERM_REGEXES = BLOCKED_METADATA_TERMS.map((term) => ({
  term,
  regex: new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?\\b`, "i"),
}));

/**
 * Rejects museum catalog records depicting physical decorative objects,
 * miniatures, jewelry, empty frames, or stock clipart/mockup assets unless
 * the user explicitly searched for that term.
 */
export function isLowVisualQualityArtwork(input: ArtworkQualityInput): boolean {
  const combined = [
    input.title ?? "",
    input.medium ?? "",
    input.objectType ?? "",
    input.classification ?? "",
    ...(input.tags ?? []),
  ]
    .join(" ")
    .toLowerCase();

  if (!combined.trim()) return false;
  const userQuery = (input.userSearchQuery ?? "").toLowerCase();

  for (const { regex } of BLOCKED_TERM_REGEXES) {
    if (regex.test(combined) && !regex.test(userQuery)) {
      return true;
    }
  }
  return false;
}

interface RegionStats {
  meanL: number;
  meanChroma: number;
  stdL: number;
}

function measureRectStats(
  rgb: Buffer,
  strideW: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): RegionStats {
  let sumL = 0;
  let sumL2 = 0;
  let sumChroma = 0;
  let count = 0;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = (y * strideW + x) * 3;
      const r = rgb[idx] ?? 0;
      const g = rgb[idx + 1] ?? 0;
      const b = rgb[idx + 2] ?? 0;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      sumL += lum;
      sumL2 += lum * lum;
      sumChroma += maxC - minC;
      count++;
    }
  }

  if (count === 0) {
    return { meanL: 0, meanChroma: 0, stdL: 0 };
  }
  const meanL = sumL / count;
  const variance = Math.max(0, sumL2 / count - meanL * meanL);
  return {
    meanL,
    meanChroma: sumChroma / count,
    stdL: Math.sqrt(variance),
  };
}

/**
 * Detects museum studio photographs where an artwork (or ornate physical frame)
 * floats inside a uniform dark charcoal/black backdrop along all four edges.
 */
export async function hasDarkMuseumStudioBackdrop(imageBuffer: Buffer): Promise<boolean> {
  try {
    const size = 96;
    const rgb = await sharp(imageBuffer)
      .rotate()
      .removeAlpha()
      .resize(size, size, { fit: "fill" })
      .raw()
      .toBuffer();

    if (rgb.length < size * size * 3) {
      return false;
    }

    const top = measureRectStats(rgb, size, 0, 0, size - 1, 4);
    const bottom = measureRectStats(rgb, size, 0, size - 5, size - 1, size - 1);
    const left = measureRectStats(rgb, size, 0, 0, 4, size - 1);
    const right = measureRectStats(rgb, size, size - 5, 0, size - 1, size - 1);
    const strips = [top, bottom, left, right];

    const allStripsDarkUniformNeutral = strips.every(
      (s) => s.meanL < 68 && s.meanChroma < 26 && s.stdL < 18
    );
    if (!allStripsDarkUniformNeutral) {
      return false;
    }

    const stripMeans = strips.map((s) => s.meanL);
    const avgBorderL = stripMeans.reduce((a, b) => a + b, 0) / strips.length;
    if (Math.max(...stripMeans) - Math.min(...stripMeans) >= 16) {
      return false;
    }

    const center = measureRectStats(rgb, size, 24, 24, 71, 71);
    return center.meanL - avgBorderL >= 28 || center.stdL >= 28;
  } catch {
    return false;
  }
}
