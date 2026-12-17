import sharp from "sharp";
import type { AppLanguage } from "@openpaper/shared";
import type { ArtworkRecord } from "./artClient.js";

export type ConcreteGenerativeStyle =
  | "bauhaus"
  | "mondrian"
  | "midcentury"
  | "swiss-poster"
  | "color-field"
  | "op-art";

export type GenerativeArtStyle = "all" | ConcreteGenerativeStyle;

export const GENERATIVE_STYLE_ORDER: readonly ConcreteGenerativeStyle[] = [
  "bauhaus",
  "mondrian",
  "midcentury",
  "swiss-poster",
  "color-field",
  "op-art",
];

export const GENERATIVE_STYLE_LABELS: Record<GenerativeArtStyle, { de: string; en: string }> = {
  all: {
    de: "Alle Studio-Stile (Bauhaus bis Op-Art)",
    en: "All Studio Styles (Bauhaus to Op-Art)",
  },
  bauhaus: {
    de: "Bauhaus & Konstruktivismus",
    en: "Bauhaus & Constructivism",
  },
  mondrian: {
    de: "De Stijl / Mondrian-Raster",
    en: "De Stijl / Mondrian Grid",
  },
  midcentury: {
    de: "Mid-Century Modern & Matisse Cut-Outs",
    en: "Mid-Century Modern & Cut-Outs",
  },
  "swiss-poster": {
    de: "Schweizer Grafik & Ausstellungsplakat",
    en: "Swiss Graphic & Exhibition Poster",
  },
  "color-field": {
    de: "Color Field & Minimalismus",
    en: "Color Field & Minimalism",
  },
  "op-art": {
    de: "Op-Art & Kinetische Geometrie",
    en: "Op-Art & Kinetic Geometry",
  },
};

// Strictly calibrated native Spectra-6 ink hex values (0-error quantization).
const INK = "#000000";
const PAPER = "#FFFFFF";
const RED = "#FF0000";
const BLUE = "#0000FF";
const YELLOW = "#FFFF00";
const GREEN = "#00FF00";

interface StudioPalette {
  name: string;
  ground: string;
  ink: string;
  accents: readonly [string, string, ...string[]];
}

const STUDIO_PALETTES: readonly StudioPalette[] = [
  { name: "Bauhaus Primary", ground: PAPER, ink: INK, accents: [RED, BLUE, YELLOW] },
  { name: "Klein & Vermilion", ground: PAPER, ink: INK, accents: [BLUE, RED, YELLOW] },
  { name: "Ochre & Cobalt", ground: PAPER, ink: INK, accents: [YELLOW, BLUE, RED] },
  { name: "Botanical Modern", ground: PAPER, ink: INK, accents: [GREEN, YELLOW, RED] },
  { name: "Nordic Cobalt", ground: PAPER, ink: INK, accents: [BLUE, GREEN, YELLOW] },
  { name: "Noir Constructivist", ground: INK, ink: PAPER, accents: [RED, YELLOW, BLUE] },
];

type Rng = () => number;

function mulberry32(seed: number): Rng {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function randRange(rng: Rng, min: number, max: number): number {
  return min + (max - min) * rng();
}

function randInt(rng: Rng, minInclusive: number, maxInclusive: number): number {
  return minInclusive + Math.floor(rng() * (maxInclusive - minInclusive + 1));
}

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]!;
}

function r1(n: number): string {
  return n.toFixed(1);
}

function pickPalette(rng: Rng, allowNoir = true): StudioPalette {
  // Favor bright gallery-paper grounds (5:1 ratio) unless Noir fits the style
  const roll = rng();
  if (!allowNoir || roll < 0.86) {
    const light = STUDIO_PALETTES.slice(0, 5);
    return light[Math.floor(rng() * light.length)]!;
  }
  return STUDIO_PALETTES[5]!;
}

function svgWrapper(w: number, h: number, ground: string, body: string): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="geometricPrecision">`,
    `<rect x="0" y="0" width="${w}" height="${h}" fill="${ground}"/>`,
    body,
    `</svg>`,
  ].join("");
}

// ---------------------------------------------------------------------------
// 1. Bauhaus & Constructivism
// ---------------------------------------------------------------------------
function buildBauhausSvg(
  w: number,
  h: number,
  rng: Rng
): { svg: string; paletteName: string; compositionVariant: string } {
  const pal = pickPalette(rng, true);
  const m = Math.round(Math.min(w, h) * 0.06);
  const x0 = m;
  const y0 = m;
  const cw = w - 2 * m;
  const ch = h - 2 * m;
  const u = Math.min(cw, ch);

  const flipX = rng() > 0.5;
  const flipY = rng() > 0.5;
  const ax = x0 + cw * (flipX ? randRange(rng, 0.34, 0.44) : randRange(rng, 0.56, 0.66));
  const ay = y0 + ch * (flipY ? randRange(rng, 0.32, 0.42) : randRange(rng, 0.54, 0.64));

  const mainR = u * randRange(rng, 0.27, 0.33);
  const strokeThin = Math.max(2, Math.round(u * 0.0045));
  const barW = Math.round(u * randRange(rng, 0.036, 0.05));
  const a0 = pal.accents[0];
  const a1 = pal.accents[1];
  const a2 = pal.accents[2] ?? pal.ink;

  // Orthogonal anchor block in contrasting quadrant
  const blockW = cw * randRange(rng, 0.26, 0.36);
  const blockH = ch * randRange(rng, 0.22, 0.34);
  const blockX = flipX ? x0 + cw * 0.52 : x0 + cw * 0.08;
  const blockY = flipY ? y0 + ch * 0.58 : y0 + ch * 0.08;

  // Constructivist beam rotated cleanly at an intentional architectural angle
  const angle = (flipX ? -1 : 1) * pick(rng, [32, 38, 45, 52]);
  const beamX = ax + (flipX ? u * 0.1 : -u * 0.1);
  const beamY = ay;
  const beamLen = Math.hypot(cw, ch) * 0.85;

  // Quarter-arc counter-form
  const arcR = u * randRange(rng, 0.17, 0.23);
  const arcCornerX = flipX ? x0 + cw * 0.88 : x0 + cw * 0.12;
  const arcCornerY = flipY ? y0 + ch * 0.14 : y0 + ch * 0.86;
  const arcPath = flipX
    ? flipY
      ? `M ${r1(arcCornerX)} ${r1(arcCornerY)} L ${r1(arcCornerX - arcR)} ${r1(arcCornerY)} A ${r1(arcR)} ${r1(arcR)} 0 0 0 ${r1(arcCornerX)} ${r1(arcCornerY + arcR)} Z`
      : `M ${r1(arcCornerX)} ${r1(arcCornerY)} L ${r1(arcCornerX - arcR)} ${r1(arcCornerY)} A ${r1(arcR)} ${r1(arcR)} 0 0 1 ${r1(arcCornerX)} ${r1(arcCornerY - arcR)} Z`
    : flipY
      ? `M ${r1(arcCornerX)} ${r1(arcCornerY)} L ${r1(arcCornerX + arcR)} ${r1(arcCornerY)} A ${r1(arcR)} ${r1(arcR)} 0 0 1 ${r1(arcCornerX)} ${r1(arcCornerY + arcR)} Z`
      : `M ${r1(arcCornerX)} ${r1(arcCornerY)} L ${r1(arcCornerX + arcR)} ${r1(arcCornerY)} A ${r1(arcR)} ${r1(arcR)} 0 0 0 ${r1(arcCornerX)} ${r1(arcCornerY - arcR)} Z`;

  // Small solid counterweight circle near intersection
  const smallR = u * randRange(rng, 0.055, 0.075);
  const smallX = blockX + (flipX ? -smallR * 0.8 : blockW + smallR * 0.8);
  const smallY = blockY + blockH * 0.5;

  // Rhythm trio bars along minor axis
  const stripX = flipX ? x0 + cw * 0.1 : x0 + cw * 0.72;
  const stripY = flipY ? y0 + ch * 0.12 : y0 + ch * 0.76;
  const stripW = u * 0.14;
  const stripH = Math.max(6, Math.round(u * 0.014));
  const stripGap = stripH * 2;

  const layers: string[] = [
    `<defs><clipPath id="stage"><rect x="${x0}" y="${y0}" width="${cw}" height="${ch}"/></clipPath></defs>`,
    `<rect x="${x0}" y="${y0}" width="${cw}" height="${ch}" fill="none" stroke="${pal.ink}" stroke-width="${Math.max(2, Math.round(strokeThin * 0.75))}" opacity="1"/>`,
    `<g clip-path="url(#stage)">`,
    // Secondary orthogonal block
    `<rect x="${r1(blockX)}" y="${r1(blockY)}" width="${r1(blockW)}" height="${r1(blockH)}" fill="${a1}"/>`,
    // Monumental focal circle (either full or sliced half-orb)
    rng() > 0.35
      ? `<circle cx="${r1(ax)}" cy="${r1(ay)}" r="${r1(mainR)}" fill="${a0}"/>`
      : `<path d="M ${r1(ax - mainR)} ${r1(ay)} A ${r1(mainR)} ${r1(mainR)} 0 0 ${flipY ? 1 : 0} ${r1(ax + mainR)} ${r1(ay)} Z" fill="${a0}"/>`,
    // Quarter-circle balance element
    `<path d="${arcPath}" fill="${a2}"/>`,
    // Bold diagonal constructivist beam
    `<rect x="${r1(-barW / 2)}" y="${r1(-beamLen / 2)}" width="${r1(barW)}" height="${r1(beamLen)}" fill="${pal.ink}" transform="translate(${r1(beamX)},${r1(beamY)}) rotate(${angle})"/>`,
    // Intersecting fine architectural crosshairs
    `<line x1="${x0}" y1="${r1(ay)}" x2="${x0 + cw}" y2="${r1(ay)}" stroke="${pal.ink}" stroke-width="${strokeThin}"/>`,
    `<line x1="${r1(ax)}" y1="${y0}" x2="${r1(ax)}" y2="${y0 + ch}" stroke="${pal.ink}" stroke-width="${strokeThin}"/>`,
    // Counterweight ring & rhythm stripes
    `<circle cx="${r1(smallX)}" cy="${r1(smallY)}" r="${r1(smallR)}" fill="${pal.ground}" stroke="${pal.ink}" stroke-width="${Math.max(3, Math.round(u * 0.012))}"/>`,
    `<rect x="${r1(stripX)}" y="${r1(stripY)}" width="${r1(stripW)}" height="${stripH}" fill="${pal.ink}"/>`,
    `<rect x="${r1(stripX)}" y="${r1(stripY + stripGap)}" width="${r1(stripW * 0.72)}" height="${stripH}" fill="${a0}"/>`,
    `<rect x="${r1(stripX)}" y="${r1(stripY + stripGap * 2)}" width="${r1(stripW * 0.48)}" height="${stripH}" fill="${pal.ink}"/>`,
    `</g>`,
  ];

  return {
    svg: svgWrapper(w, h, pal.ground, layers.join("")),
    paletteName: pal.name,
    compositionVariant: "asym-constructivist",
  };
}

// ---------------------------------------------------------------------------
// 2. De Stijl / Mondrian BSP Grid
// ---------------------------------------------------------------------------
interface GridRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SplitBar {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function rectsTouch(a: GridRect, b: GridRect): boolean {
  const eps = 2;
  const xOverlap = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const yOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  const touchVertical =
    (Math.abs(a.x + a.w - b.x) < eps || Math.abs(b.x + b.w - a.x) < eps) && yOverlap > 0;
  const touchHorizontal =
    (Math.abs(a.y + a.h - b.y) < eps || Math.abs(b.y + b.h - a.y) < eps) && xOverlap > 0;
  return touchVertical || touchHorizontal;
}

function buildMondrianSvg(
  w: number,
  h: number,
  rng: Rng
): { svg: string; paletteName: string; compositionVariant: string } {
  const m = Math.round(Math.min(w, h) * 0.045);
  const x0 = m;
  const y0 = m;
  const cw = w - 2 * m;
  const ch = h - 2 * m;
  const bar = Math.max(8, Math.round(Math.min(w, h) * 0.015));

  const minW = cw * 0.14;
  const minH = ch * 0.13;

  let leaves: GridRect[] = [{ x: x0, y: y0, w: cw, h: ch }];
  const splits: SplitBar[] = [];

  const targetCells = randInt(rng, 8, 12);
  let guard = 0;
  while (leaves.length < targetCells && guard < 60) {
    guard++;
    // Pick among the larger cells so composition stays harmonious
    leaves.sort((a, b) => b.w * b.h - a.w * a.h);
    const candidates = leaves.slice(0, Math.min(4, leaves.length));
    const idx = Math.floor(rng() * candidates.length);
    const cell = candidates[idx]!;
    const canSplitV = cell.w >= minW * 2.1;
    const canSplitH = cell.h >= minH * 2.1;
    if (!canSplitV && !canSplitH) break;

    const splitV =
      canSplitV && canSplitH ? cell.w / cw >= cell.h / ch || rng() > 0.45 : canSplitV;

    leaves = leaves.filter((l) => l !== cell);
    if (splitV) {
      const cut = Math.round(cell.w * randRange(rng, 0.34, 0.66));
      const lx = cell.x + cut;
      leaves.push(
        { x: cell.x, y: cell.y, w: cut, h: cell.h },
        { x: lx, y: cell.y, w: cell.w - cut, h: cell.h }
      );
      splits.push({ x1: lx, y1: cell.y, x2: lx, y2: cell.y + cell.h });
    } else {
      const cut = Math.round(cell.h * randRange(rng, 0.34, 0.66));
      const ly = cell.y + cut;
      leaves.push(
        { x: cell.x, y: cell.y, w: cell.w, h: cut },
        { x: cell.x, y: ly, w: cell.w, h: cell.h - cut }
      );
      splits.push({ x1: cell.x, y1: ly, x2: cell.x + cell.w, y2: ly });
    }
  }

  // Assign non-adjacent primary color fills while keeping >= 65% crisp white
  const colorPool = rng() > 0.35 ? [RED, BLUE, YELLOW, INK] : [BLUE, RED, YELLOW];
  const colored: Array<{ rect: GridRect; color: string }> = [];
  const shuffled = [...leaves].sort(() => rng() - 0.5);
  const maxColoredArea = cw * ch * 0.36;
  let coloredArea = 0;

  for (const rect of shuffled) {
    if (colored.length >= 4) break;
    const area = rect.w * rect.h;
    if (coloredArea + area > maxColoredArea && colored.length >= 2) continue;
    const touchesSameOrAny = colored.some((c) => rectsTouch(c.rect, rect));
    if (touchesSameOrAny && colored.length >= 2) continue;

    const color = colorPool[colored.length % colorPool.length]!;
    colored.push({ rect, color });
    coloredArea += area;
  }

  // Guarantee at least 2 colored panels for unmistakable Mondrian presence
  if (colored.length < 2 && shuffled.length >= 2) {
    colored.length = 0;
    const sortedSmall = [...leaves].sort((a, b) => a.w * a.h - b.w * b.h);
    colored.push({ rect: sortedSmall[0]!, color: RED });
    colored.push({ rect: sortedSmall[1]!, color: BLUE });
    if (sortedSmall.length > 3) {
      colored.push({ rect: sortedSmall[sortedSmall.length - 2]!, color: YELLOW });
    }
  }

  const parts: string[] = [];
  for (const c of colored) {
    parts.push(
      `<rect x="${c.rect.x}" y="${c.rect.y}" width="${c.rect.w}" height="${c.rect.h}" fill="${c.color}"/>`
    );
  }
  for (const s of splits) {
    if (s.x1 === s.x2) {
      parts.push(
        `<rect x="${Math.round(s.x1 - bar / 2)}" y="${Math.round(s.y1 - bar / 2)}" width="${bar}" height="${Math.round(s.y2 - s.y1 + bar)}" fill="${INK}"/>`
      );
    } else {
      parts.push(
        `<rect x="${Math.round(s.x1 - bar / 2)}" y="${Math.round(s.y1 - bar / 2)}" width="${Math.round(s.x2 - s.x1 + bar)}" height="${bar}" fill="${INK}"/>`
      );
    }
  }
  // Crisp outer Neoplastic border
  parts.push(
    `<rect x="${x0}" y="${y0}" width="${cw}" height="${ch}" fill="none" stroke="${INK}" stroke-width="${bar}"/>`
  );

  return {
    svg: svgWrapper(w, h, PAPER, parts.join("")),
    paletteName: "De Stijl Primary",
    compositionVariant: "bsp-neoplastic",
  };
}

// ---------------------------------------------------------------------------
// 3. Mid-Century Modern & Matisse Cut-Outs
// ---------------------------------------------------------------------------
function drawCutOutMotif(
  kind: number,
  x: number,
  y: number,
  w: number,
  h: number,
  fg: string,
  secondary: string,
  ground: string,
  rng: Rng
): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r = Math.min(w, h) * 0.44;
  const rot = pick(rng, [0, 90, 180, 270]);

  switch (kind % 6) {
    case 0: {
      // Classic Mid-Century Architectural Arch + Orb
      const archW = w * 0.78;
      const archX = x + (w - archW) / 2;
      const rad = archW / 2;
      const topY = y + h * 0.1 + rad;
      const botY = y + h * 0.92;
      const orbR = rad * 0.36;
      return `<g transform="rotate(${rot === 180 ? 180 : 0} ${r1(cx)} ${r1(cy)})">
        <path d="M ${r1(archX)} ${r1(botY)} L ${r1(archX)} ${r1(topY)} A ${r1(rad)} ${r1(rad)} 0 0 1 ${r1(archX + archW)} ${r1(topY)} L ${r1(archX + archW)} ${r1(botY)} Z" fill="${fg}"/>
        <circle cx="${r1(cx)}" cy="${r1(topY + (botY - topY) * 0.25)}" r="${r1(orbR)}" fill="${secondary}"/>
      </g>`;
    }
    case 1: {
      // Opposing Semicircles (Ellsworth Kelly / Palm Springs balance)
      const rad = Math.min(w * 0.42, h * 0.38);
      return `<path d="M ${r1(cx - rad)} ${r1(y + h * 0.12)} A ${r1(rad)} ${r1(rad)} 0 0 0 ${r1(cx + rad)} ${r1(y + h * 0.12)} Z" fill="${fg}"/>
        <path d="M ${r1(cx - rad)} ${r1(y + h * 0.88)} A ${r1(rad)} ${r1(rad)} 0 0 1 ${r1(cx + rad)} ${r1(y + h * 0.88)} Z" fill="${secondary}"/>`;
    }
    case 2: {
      // Bold Quarter-Circle Botanical Sweep
      const xL = x + w * 0.08;
      const xR = x + w * 0.92;
      const yT = y + h * 0.08;
      const yB = y + h * 0.92;
      const pw = xR - xL;
      const ph = yB - yT;
      return `<g transform="rotate(${rot} ${r1(cx)} ${r1(cy)})">
        <path d="M ${r1(xL)} ${r1(yB)} L ${r1(xL)} ${r1(yT)} A ${r1(pw)} ${r1(ph)} 0 0 1 ${r1(xR)} ${r1(yB)} Z" fill="${fg}"/>
        <circle cx="${r1(xR - pw * 0.22)}" cy="${r1(yT + ph * 0.22)}" r="${r1(Math.min(pw, ph) * 0.17)}" fill="${secondary}"/>
      </g>`;
    }
    case 3: {
      // Split Horizon Block + Floating Sun
      const splitY = y + h * 0.54;
      const sunR = Math.min(w, h) * 0.21;
      return `<rect x="${r1(x + w * 0.08)}" y="${r1(splitY)}" width="${r1(w * 0.84)}" height="${r1(h * 0.38)}" rx="${r1(Math.min(w, h) * 0.04)}" fill="${fg}"/>
        <circle cx="${r1(cx)}" cy="${r1(y + h * 0.34)}" r="${r1(sunR)}" fill="${secondary}"/>`;
    }
    case 4: {
      // Matisse Nested Leaf / Twin Domes
      const s = Math.min(w, h) * 0.82;
      const sx = cx - s / 2;
      const sy = cy - s / 2;
      const rad = s * 0.48;
      return `<rect x="${r1(sx)}" y="${r1(sy)}" width="${r1(s)}" height="${r1(s)}" fill="${fg}"/>
        <path d="M ${r1(sx)} ${r1(sy + s)} A ${r1(rad * 1.9)} ${r1(rad * 1.9)} 0 0 1 ${r1(sx + s)} ${r1(sy)} L ${r1(sx + s)} ${r1(sy + s)} Z" fill="${secondary}"/>
        <circle cx="${r1(sx + s * 0.28)}" cy="${r1(sy + s * 0.28)}" r="${r1(s * 0.13)}" fill="${ground}"/>`;
    }
    default: {
      // Totem Pill + Concentric Disc
      const pw = w * 0.56;
      const ph = h * 0.82;
      return `<rect x="${r1(cx - pw / 2)}" y="${r1(cy - ph / 2)}" width="${r1(pw)}" height="${r1(ph)}" rx="${r1(pw / 2)}" fill="${fg}"/>
        <circle cx="${r1(cx)}" cy="${r1(cy - ph * 0.16)}" r="${r1(r * 0.42)}" fill="${ground}"/>
        <circle cx="${r1(cx)}" cy="${r1(cy + ph * 0.18)}" r="${r1(r * 0.34)}" fill="${secondary}"/>`;
    }
  }
}

function buildMidcenturySvg(
  w: number,
  h: number,
  rng: Rng
): { svg: string; paletteName: string; compositionVariant: string } {
  const pal = pickPalette(rng, false);
  const m = Math.round(Math.min(w, h) * 0.065);
  const gap = Math.round(Math.min(w, h) * 0.032);
  const isLandscape = w > h;
  const cols = isLandscape ? 3 : 2;
  const rows = isLandscape ? 2 : 3;

  const cellW = (w - 2 * m - gap * (cols - 1)) / cols;
  const cellH = (h - 2 * m - gap * (rows - 1)) / rows;

  const swatches = [pal.ink, pal.accents[0], pal.accents[1], pal.accents[2] ?? pal.accents[0]];
  const offset = randInt(rng, 0, 5);
  const parts: string[] = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const idx = row * cols + col;
      const x = m + col * (cellW + gap);
      const y = m + row * (cellH + gap);
      const fg = swatches[(idx + randInt(rng, 0, 1)) % swatches.length]!;
      let secondary = swatches[(idx + 2) % swatches.length]!;
      if (secondary === fg) secondary = pal.ink === fg ? pal.accents[0] : pal.ink;
      parts.push(drawCutOutMotif(idx + offset, x, y, cellW, cellH, fg, secondary, pal.ground, rng));
    }
  }

  return {
    svg: svgWrapper(w, h, pal.ground, parts.join("")),
    paletteName: pal.name,
    compositionVariant: `${cols}x${rows}-cutout-grid`,
  };
}

// ---------------------------------------------------------------------------
// 4. Swiss Graphic & Exhibition Poster
// ---------------------------------------------------------------------------
function buildSwissPosterSvg(
  w: number,
  h: number,
  rng: Rng
): { svg: string; paletteName: string; compositionVariant: string } {
  const pal = pickPalette(rng, true);
  const m = Math.round(Math.min(w, h) * 0.055);
  const x0 = m;
  const y0 = m;
  const cw = w - 2 * m;
  const ch = h - 2 * m;
  const u = Math.min(cw, ch);
  const variant = randInt(rng, 0, 2);

  if (variant === 0) {
    // Concentric Musica-Viva Arcs
    const px = x0 + cw * (rng() > 0.5 ? randRange(rng, 0.22, 0.34) : randRange(rng, 0.66, 0.78));
    const py = y0 + ch * randRange(rng, 0.58, 0.76);
    const maxR = Math.hypot(Math.max(px - x0, x0 + cw - px), Math.max(py - y0, y0 + ch - py)) * 0.96;
    const rings = randInt(rng, 7, 10);
    const step = maxR / rings;
    const ringColors = [pal.accents[0], pal.ink, pal.ground, pal.accents[1], pal.ink, pal.ground];

    const ringEls: string[] = [];
    for (let i = rings; i >= 1; i--) {
      const r = i * step;
      const color = i === 1 ? pal.accents[0] : ringColors[i % ringColors.length]!;
      ringEls.push(`<circle cx="${r1(px)}" cy="${r1(py)}" r="${r1(r)}" fill="${color}"/>`);
    }
    const body = [
      `<defs><clipPath id="stage"><rect x="${x0}" y="${y0}" width="${cw}" height="${ch}"/></clipPath></defs>`,
      `<g clip-path="url(#stage)">${ringEls.join("")}</g>`,
      `<rect x="${x0}" y="${y0}" width="${cw}" height="${ch}" fill="none" stroke="${pal.ink}" stroke-width="${Math.max(3, Math.round(u * 0.006))}"/>`,
    ].join("");
    return { svg: svgWrapper(w, h, pal.ground, body), paletteName: pal.name, compositionVariant: "concentric-arcs" };
  }

  if (variant === 1) {
    // Kinetic Exponential Rhythm Bars
    const isLandscape = w > h;
    const barCount = randInt(rng, 8, 12);
    const els: string[] = [
      `<defs><clipPath id="stage"><rect x="${x0}" y="${y0}" width="${cw}" height="${ch}"/></clipPath></defs>`,
    ];
    const span = isLandscape ? ch : cw;
    const weights: number[] = [];
    for (let i = 0; i < barCount; i++) {
      weights.push(Math.pow(1.22, i));
    }
    const totalW = weights.reduce((a, b) => a + b, 0);
    const accentIdx = Math.floor(barCount * 0.65);

    let cursor = 0;
    const barParts: string[] = [];
    for (let i = 0; i < barCount; i++) {
      const fullSlice = (weights[i]! / totalW) * span;
      const solidThickness = fullSlice * 0.64;
      const fill = i === accentIdx ? pal.accents[0] : i === accentIdx - 2 ? pal.accents[1] : pal.ink;
      if (isLandscape) {
        barParts.push(`<rect x="${x0}" y="${r1(y0 + cursor)}" width="${cw}" height="${r1(solidThickness)}" fill="${fill}"/>`);
      } else {
        barParts.push(`<rect x="${r1(x0 + cursor)}" y="${y0}" width="${r1(solidThickness)}" height="${ch}" fill="${fill}"/>`);
      }
      cursor += fullSlice;
    }

    // Crisp geometric accent disc anchoring the rhythm bars
    const discR = u * 0.16;
    const dx = x0 + cw * (isLandscape ? 0.72 : 0.34);
    const dy = y0 + ch * (isLandscape ? 0.36 : 0.68);
    barParts.push(`<circle cx="${r1(dx)}" cy="${r1(dy)}" r="${r1(discR)}" fill="${pal.accents[1]}"/>`);

    els.push(`<g clip-path="url(#stage)">${barParts.join("")}</g>`);
    els.push(`<rect x="${x0}" y="${y0}" width="${cw}" height="${ch}" fill="none" stroke="${pal.ink}" stroke-width="${Math.max(3, Math.round(u * 0.006))}"/>`);
    return { svg: svgWrapper(w, h, pal.ground, els.join("")), paletteName: pal.name, compositionVariant: "rhythm-bars" };
  }

  // Modular Swiss Geometric Matrix
  const cols = w > h ? 6 : 4;
  const rows = w > h ? 4 : 5;
  const cellW = cw / cols;
  const cellH = ch / rows;
  const a0 = pal.accents[0];
  const a1 = pal.accents[1];
  const parts: string[] = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const tx = x0 + col * cellW;
      const ty = y0 + row * cellH;
      const pattern = (row * 3 + col * 5 + Math.floor(rng() * 4)) % 6;
      const fg = pattern % 2 === 0 ? a0 : pattern === 3 ? a1 : pal.ink;

      if (pattern === 0) {
        parts.push(`<rect x="${r1(tx)}" y="${r1(ty)}" width="${r1(cellW)}" height="${r1(cellH)}" fill="${fg}"/>`);
      } else if (pattern === 1) {
        parts.push(`<path d="M ${r1(tx)} ${r1(ty)} L ${r1(tx + cellW)} ${r1(ty)} A ${r1(cellW)} ${r1(cellH)} 0 0 1 ${r1(tx)} ${r1(ty + cellH)} Z" fill="${fg}"/>`);
      } else if (pattern === 2) {
        parts.push(`<path d="M ${r1(tx + cellW)} ${r1(ty + cellH)} L ${r1(tx)} ${r1(ty + cellH)} A ${r1(cellW)} ${r1(cellH)} 0 0 1 ${r1(tx + cellW)} ${r1(ty)} Z" fill="${fg}"/>`);
      } else if (pattern === 3) {
        parts.push(`<polygon points="${r1(tx)},${r1(ty)} ${r1(tx + cellW)},${r1(ty)} ${r1(tx + cellW)},${r1(ty + cellH)}" fill="${fg}"/>`);
      } else if (pattern === 4) {
        parts.push(`<circle cx="${r1(tx + cellW / 2)}" cy="${r1(ty + cellH / 2)}" r="${r1(Math.min(cellW, cellH) * 0.42)}" fill="${fg}"/>`);
      }
      // pattern === 5 deliberately left as crisp negative space
    }
  }
  parts.push(
    `<rect x="${x0}" y="${y0}" width="${cw}" height="${ch}" fill="none" stroke="${pal.ink}" stroke-width="${Math.max(3, Math.round(u * 0.006))}"/>`
  );
  return { svg: svgWrapper(w, h, pal.ground, parts.join("")), paletteName: pal.name, compositionVariant: "swiss-matrix" };
}

// ---------------------------------------------------------------------------
// 5. Color Field & Minimalism (Rothko / Kelly)
// ---------------------------------------------------------------------------
function buildColorFieldSvg(
  w: number,
  h: number,
  rng: Rng
): { svg: string; paletteName: string; compositionVariant: string } {
  const pal = pickPalette(rng, false);
  const m = Math.round(Math.min(w, h) * 0.06);
  const x0 = m;
  const y0 = m;
  const cw = w - 2 * m;
  const ch = h - 2 * m;
  const u = Math.min(cw, ch);
  const variant = randInt(rng, 0, 2);

  if (variant === 0) {
    // Serene Horizon Plane + Sculptural Solar Orb
    const split = randRange(rng, 0.56, 0.68);
    const horizonY = Math.round(ch * split);
    const sky = pal.ground;
    const plane = rng() > 0.45 ? pal.accents[0] : pal.ink;
    const orbColor = plane === RED ? YELLOW : pal.accents[1] === plane ? RED : pal.accents[1];
    const orbR = Math.round(u * randRange(rng, 0.2, 0.27));
    const orbX = Math.round(cw * randRange(rng, 0.42, 0.58));
    const orbY = Math.round(horizonY - orbR * randRange(rng, 0.2, 0.75));
    const body = [
      `<defs><clipPath id="stage"><rect x="${x0}" y="${y0}" width="${cw}" height="${ch}"/></clipPath></defs>`,
      `<g clip-path="url(#stage)">`,
      `<rect x="${x0}" y="${y0}" width="${cw}" height="${ch}" fill="${sky}"/>`,
      `<circle cx="${x0 + orbX}" cy="${y0 + orbY}" r="${orbR}" fill="${orbColor}"/>`,
      `<rect x="${x0}" y="${y0 + horizonY}" width="${cw}" height="${ch - horizonY}" fill="${plane}"/>`,
      `</g>`,
      `<rect x="${x0}" y="${y0}" width="${cw}" height="${ch}" fill="none" stroke="${pal.ink}" stroke-width="${Math.max(2, Math.round(u * 0.004))}"/>`,
    ].join("");
    return { svg: svgWrapper(w, h, PAPER, body), paletteName: pal.name, compositionVariant: "horizon-orb" };
  }

  if (variant === 1) {
    // Rothko-inspired Proportion Bands on Cotton White
    const padX = Math.round(cw * 0.08);
    const padY = Math.round(ch * 0.08);
    const bw = cw - padX * 2;
    const gap = Math.round(ch * 0.04);
    const availH = ch - padY * 2 - gap * 2;
    const h1 = Math.round(availH * randRange(rng, 0.46, 0.56));
    const h2 = Math.round(availH * randRange(rng, 0.2, 0.28));
    const h3 = Math.max(24, availH - h1 - h2);
    const c1 = pal.accents[0];
    const c2 = pal.accents[1];
    const c3 = rng() > 0.5 ? pal.ink : pal.accents[2] ?? pal.ink;

    const y1 = y0 + padY;
    const y2 = y1 + h1 + gap;
    const y3 = y2 + h2 + gap;
    const body = [
      `<rect x="${x0}" y="${y0}" width="${cw}" height="${ch}" fill="${PAPER}" stroke="${pal.ink}" stroke-width="${Math.max(2, Math.round(u * 0.0035))}"/>`,
      `<rect x="${x0 + padX}" y="${y1}" width="${bw}" height="${h1}" fill="${c1}"/>`,
      `<rect x="${x0 + padX}" y="${y2}" width="${bw}" height="${h2}" fill="${c2}"/>`,
      `<rect x="${x0 + padX}" y="${y3}" width="${bw}" height="${h3}" fill="${c3}"/>`,
    ].join("");
    return { svg: svgWrapper(w, h, PAPER, body), paletteName: pal.name, compositionVariant: "color-bands" };
  }

  // Ellsworth Kelly Crisp Diagonal Monolith
  const flip = rng() > 0.5;
  const k1 = pal.accents[0];
  const k2 = pal.ink;
  const p1 = flip
    ? `${x0},${y0} ${x0 + cw * 0.72},${y0} ${x0 + cw * 0.28},${y0 + ch} ${x0},${y0 + ch}`
    : `${x0 + cw * 0.28},${y0} ${x0 + cw},${y0} ${x0 + cw},${y0 + ch} ${x0 + cw * 0.72},${y0 + ch}`;
  const p2 = flip
    ? `${x0 + cw * 0.72},${y0} ${x0 + cw},${y0} ${x0 + cw},${y0 + ch} ${x0 + cw * 0.45},${y0 + ch}`
    : `${x0},${y0} ${x0 + cw * 0.28},${y0} ${x0 + cw * 0.55},${y0 + ch} ${x0},${y0 + ch}`;
  const body = [
    `<defs><clipPath id="stage"><rect x="${x0}" y="${y0}" width="${cw}" height="${ch}"/></clipPath></defs>`,
    `<g clip-path="url(#stage)">`,
    `<polygon points="${p1}" fill="${k1}"/>`,
    `<polygon points="${p2}" fill="${k2}"/>`,
    `</g>`,
    `<rect x="${x0}" y="${y0}" width="${cw}" height="${ch}" fill="none" stroke="${pal.ink}" stroke-width="${Math.max(2, Math.round(u * 0.004))}"/>`,
  ].join("");
  return { svg: svgWrapper(w, h, PAPER, body), paletteName: pal.name, compositionVariant: "hard-edge-diagonal" };
}

// ---------------------------------------------------------------------------
// 6. Op-Art & Kinetic Geometry (Vasarely / Riley)
// ---------------------------------------------------------------------------
function buildOpArtSvg(
  w: number,
  h: number,
  rng: Rng
): { svg: string; paletteName: string; compositionVariant: string } {
  const pal = pickPalette(rng, false);
  const m = Math.round(Math.min(w, h) * 0.055);
  const x0 = m;
  const y0 = m;
  const cw = w - 2 * m;
  const ch = h - 2 * m;
  const u = Math.min(cw, ch);
  const variant = randInt(rng, 0, 1);

  if (variant === 0) {
    // Bridget Riley Optical Wave Ribbons + Shifted Focal Orb
    const isLandscape = w > h;
    const count = 17;
    const cycles = randRange(rng, 1.5, 2.5);
    const amp = (isLandscape ? ch : cw) * 0.045;
    const steps = 36;
    const bandW = (isLandscape ? ch : cw) / count;

    const makeWavePaths = (phaseShift: number, darkColor: string, lightColor: string): string => {
      const paths: string[] = [];
      for (let i = -2; i < count + 2; i++) {
        const fill = Math.abs(i) % 2 === 0 ? darkColor : lightColor;
        const ptsA: string[] = [];
        const ptsB: string[] = [];
        const posA = i * bandW;
        const posB = (i + 1) * bandW;

        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const wave = Math.sin(t * Math.PI * 2 * cycles + phaseShift) * amp;
          if (isLandscape) {
            const px = x0 + t * cw;
            ptsA.push(`${r1(px)},${r1(y0 + posA + wave)}`);
            ptsB.unshift(`${r1(px)},${r1(y0 + posB + wave)}`);
          } else {
            const py = y0 + t * ch;
            ptsA.push(`${r1(x0 + posA + wave)},${r1(py)}`);
            ptsB.unshift(`${r1(x0 + posB + wave)},${r1(py)}`);
          }
        }
        paths.push(`<polygon points="${ptsA.concat(ptsB).join(" ")}" fill="${fill}"/>`);
      }
      return paths.join("");
    };

    const orbR = u * 0.28;
    const orbX = x0 + cw * randRange(rng, 0.42, 0.58);
    const orbY = y0 + ch * randRange(rng, 0.36, 0.62);
    const orbAccent = pal.accents[0];

    const body = [
      `<defs>
        <clipPath id="stage"><rect x="${x0}" y="${y0}" width="${cw}" height="${ch}"/></clipPath>
        <clipPath id="orb"><circle cx="${r1(orbX)}" cy="${r1(orbY)}" r="${r1(orbR)}"/></clipPath>
      </defs>`,
      `<g clip-path="url(#stage)">`,
      makeWavePaths(0, INK, PAPER),
      `<g clip-path="url(#orb)">${makeWavePaths(Math.PI, orbAccent, PAPER)}</g>`,
      `<circle cx="${r1(orbX)}" cy="${r1(orbY)}" r="${r1(orbR)}" fill="none" stroke="${INK}" stroke-width="${Math.max(4, Math.round(u * 0.008))}"/>`,
      `</g>`,
      `<rect x="${x0}" y="${y0}" width="${cw}" height="${ch}" fill="none" stroke="${INK}" stroke-width="${Math.max(3, Math.round(u * 0.006))}"/>`,
    ].join("");

    return { svg: svgWrapper(w, h, PAPER, body), paletteName: pal.name, compositionVariant: "optical-waves" };
  }

  // Vasarely Isometric Cube Cluster
  const s = Math.round(u * 0.088);
  const dx = Math.sqrt(3) * s;
  const dy = 1.5 * s;
  const cx = w / 2;
  const cy = h / 2;
  const radiusRings = 2; // 19 precision isometric cubes centered on gallery paper

  const cubes: string[] = [];
  const a0 = pal.accents[0];
  const a1 = pal.accents[1];

  for (let q = -radiusRings; q <= radiusRings; q++) {
    for (let r = -radiusRings; r <= radiusRings; r++) {
      if (Math.abs(q + r) > radiusRings) continue;
      const px = cx + dx * (q + r * 0.5);
      const py = cy + dy * r;
      const shade = (Math.abs(q) + Math.abs(r)) % 2 === 0 ? a0 : a1;

      const xMid = px;
      const xLeft = px - dx / 2;
      const xRight = px + dx / 2;
      const yTop = py - s;
      const yUpper = py - s * 0.5;
      const yCenter = py;
      const yLower = py + s * 0.5;
      const yBot = py + s;

      // Top face (crisp white), Left face (ink black), Right face (alternating vivid primary)
      cubes.push(
        `<polygon points="${r1(xMid)},${r1(yTop)} ${r1(xRight)},${r1(yUpper)} ${r1(xMid)},${r1(yCenter)} ${r1(xLeft)},${r1(yUpper)}" fill="${PAPER}" stroke="${INK}" stroke-width="2"/>`,
        `<polygon points="${r1(xLeft)},${r1(yUpper)} ${r1(xMid)},${r1(yCenter)} ${r1(xMid)},${r1(yBot)} ${r1(xLeft)},${r1(yLower)}" fill="${INK}" stroke="${INK}" stroke-width="2"/>`,
        `<polygon points="${r1(xMid)},${r1(yCenter)} ${r1(xRight)},${r1(yUpper)} ${r1(xRight)},${r1(yLower)} ${r1(xMid)},${r1(yBot)}" fill="${shade}" stroke="${INK}" stroke-width="2"/>`
      );
    }
  }

  return {
    svg: svgWrapper(w, h, PAPER, cubes.join("")),
    paletteName: pal.name,
    compositionVariant: "isometric-cubes",
  };
}

export function generateModernArtworkSvg(params: {
  style: ConcreteGenerativeStyle;
  seed: number;
  width: number;
  height: number;
}): { svg: string; paletteName: string; compositionVariant: string } {
  const w = Math.max(240, Math.round(params.width));
  const h = Math.max(240, Math.round(params.height));
  const rng = mulberry32(params.seed ^ (w * 31 + h * 17));

  switch (params.style) {
    case "bauhaus":
      return buildBauhausSvg(w, h, rng);
    case "mondrian":
      return buildMondrianSvg(w, h, rng);
    case "midcentury":
      return buildMidcenturySvg(w, h, rng);
    case "swiss-poster":
      return buildSwissPosterSvg(w, h, rng);
    case "color-field":
      return buildColorFieldSvg(w, h, rng);
    case "op-art":
      return buildOpArtSvg(w, h, rng);
  }
}

export async function renderGenerativeArtwork(params: {
  style: ConcreteGenerativeStyle;
  seed: number;
  editionNumber: number;
  width: number;
  height: number;
  language: AppLanguage;
}): Promise<{
  pngBuffer: Buffer;
  dataUri: string;
  title: string;
  subtitle: string;
  movementLabel: string;
}> {
  const { style, seed, editionNumber, width, height, language } = params;
  const generated = generateModernArtworkSvg({ style, seed, width, height });
  const pngBuffer = await sharp(Buffer.from(generated.svg), { density: 72 })
    .png({ compressionLevel: 6 })
    .toBuffer();
  const dataUri = `data:image/png;base64,${pngBuffer.toString("base64")}`;

  const movementLabel = GENERATIVE_STYLE_LABELS[style][language];
  const romanEd = String(editionNumber).padStart(2, "0");
  const title =
    language === "en"
      ? `${movementLabel} · Study No. ${romanEd}`
      : `${movementLabel} · Studie Nr. ${romanEd}`;
  const subtitle =
    language === "en"
      ? `Original Spectra-6 Vector Edition (${generated.paletteName} · ${generated.compositionVariant})`
      : `Originale Spectra-6 Vektor-Edition (${generated.paletteName} · ${generated.compositionVariant})`;

  return { pngBuffer, dataUri, title, subtitle, movementLabel };
}

function getGenerativeStylesForPreset(
  generativeStyle: GenerativeArtStyle,
  stylePreset?: string
): ConcreteGenerativeStyle[] {
  if (generativeStyle !== "all") {
    return [generativeStyle];
  }
  switch (stylePreset) {
    case "bauhaus-geometric":
      return ["bauhaus", "mondrian", "swiss-poster"];
    case "midcentury-minimal":
      return ["midcentury", "color-field"];
    case "modern-abstract":
      return ["bauhaus", "color-field", "op-art"];
    case "street-pop":
      return ["op-art", "swiss-poster", "bauhaus"];
    default:
      return [...GENERATIVE_STYLE_ORDER];
  }
}

export function buildGenerativeCandidates(params: {
  generativeStyle: GenerativeArtStyle;
  stylePreset?: string;
  orientation: "portrait" | "landscape";
  seedBase: number;
  count: number;
}): ArtworkRecord[] {
  const styles = getGenerativeStylesForPreset(params.generativeStyle, params.stylePreset);
  const ratio = params.orientation === "portrait" ? 0.75 : 1.333;
  const out: ArtworkRecord[] = [];

  for (let i = 0; i < params.count; i++) {
    const style = styles[i % styles.length]!;
    const seed = (params.seedBase + i * 2654435761) >>> 0;
    const editionNumber = ((seed % 90) + 10);
    const labelDe = GENERATIVE_STYLE_LABELS[style].de;

    out.push({
      id: `gen-${style}-${seed}`,
      source: "generative",
      museumName: "OpenPaper Generative Studio",
      museumShort: "Generative Studio",
      title: `${labelDe} · Studie #${editionNumber}`,
      artist: "OpenPaper Generative Studio",
      dateDisplay: "2026",
      year: 2026,
      medium: "Spectra-6 Native Vector Graphics",
      styleOrDept: labelDe,
      description:
        "Algorithmically composed modern graphic artwork using pure native E-Ink Spectra-6 pigment tones with zero dithering noise.",
      catalogNumber: `OP-${style.toUpperCase()}-${editionNumber}`,
      imageUrl: "",
      museumUrl: "",
      aspectRatio: ratio,
      isHighlight: true,
      tags: ["modern", style, "spectra-6", "generative"],
      licenseLabel: "CC0 1.0 · Generative Original",
      licenseShort: "CC0 · Studio",
      generativeSpec: { style, seed, editionNumber },
    });
  }

  return out;
}
