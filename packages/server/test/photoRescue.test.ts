import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { SPECTRA6_COLOR_INDICES, resolveDitherSettings } from "@openpaper/shared";
import {
  analyzeAndRescueImageBuffer,
  analyzePhotoRegion,
} from "../src/imaging/photoRescue.js";
import { processImageToSpectra6 } from "../src/imaging/spectra6Pipeline.js";

function makeSyntheticParchmentSvg(width: number, height: number, withRedSeal = false): string {
  // Parchment paper (#dfd0ad, L* ~ 83, b* ~ +20) with pale brown ink lines (#9e8d6c, L* ~ 60)
  return `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${width}" height="${height}" fill="#dfd0ad"/>
    <rect x="8" y="8" width="${width - 16}" height="${height - 16}" fill="none" stroke="#a69573" stroke-width="4"/>
    <circle cx="${Math.round(width * 0.35)}" cy="${Math.round(height * 0.4)}" r="${Math.round(Math.min(width, height) * 0.16)}" fill="none" stroke="#998764" stroke-width="5"/>
    <path d="M ${Math.round(width * 0.2)} ${Math.round(height * 0.72)} Q ${Math.round(width * 0.5)} ${Math.round(height * 0.48)} ${Math.round(width * 0.8)} ${Math.round(height * 0.74)}" fill="none" stroke="#9c8a68" stroke-width="6"/>
    <line x1="${Math.round(width * 0.55)}" y1="${Math.round(height * 0.25)}" x2="${Math.round(width * 0.78)}" y2="${Math.round(height * 0.55)}" stroke="#a1906f" stroke-width="5"/>
    ${withRedSeal ? `<circle cx="${Math.round(width * 0.74)}" cy="${Math.round(height * 0.26)}" r="${Math.round(Math.min(width, height) * 0.08)}" fill="#b82925"/>` : ""}
  </svg>`;
}

describe("3-stage automatic Spectra-6 photo rescue", () => {
  it("classifies sepia/parchment line art, eliminates yellow flood, and restores black ink contrast", async () => {
    const svg = makeSyntheticParchmentSvg(240, 240, false);
    const input = await sharp(Buffer.from(svg)).png().toBuffer();
    const { data, info } = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });

    const stats = analyzePhotoRegion(data, info.width, info.height);
    expect(stats.kind).toBe("parchment-monochrome");
    expect(stats.chromaSpread).toBeLessThan(12.5);
    expect(stats.meanCast).toBeGreaterThanOrEqual(7);

    const baseline = await processImageToSpectra6(input, {
      logicalWidth: 240,
      logicalHeight: 240,
      physicalRotation: 0,
      ditherSettings: {
        preset: "editorial-hybrid",
        autoImageRescue: false,
        exposure: 0.08,
        saturation: 0.22,
      },
    });

    const rescued = await processImageToSpectra6(input, {
      logicalWidth: 240,
      logicalHeight: 240,
      physicalRotation: 0,
      ditherSettings: {
        preset: "editorial-hybrid",
        autoImageRescue: true,
      },
    });

    let baselineYellow = 0;
    let baselineBlack = 0;
    let rescuedYellow = 0;
    let rescuedBlack = 0;
    const n = 240 * 240;
    for (let i = 0; i < n; i++) {
      if (baseline.logicalIndices[i] === SPECTRA6_COLOR_INDICES.yellow) baselineYellow++;
      if (baseline.logicalIndices[i] === SPECTRA6_COLOR_INDICES.black) baselineBlack++;
      if (rescued.logicalIndices[i] === SPECTRA6_COLOR_INDICES.yellow) rescuedYellow++;
      if (rescued.logicalIndices[i] === SPECTRA6_COLOR_INDICES.black) rescuedBlack++;
    }

    expect(rescued.diagnostics?.photoKind).toBe("parchment-monochrome");
    expect(rescued.diagnostics?.rescueApplied).toBe(true);
    expect(rescuedYellow / n).toBeLessThan(0.12);
    expect(rescuedBlack / n).toBeGreaterThan(baselineBlack / n + 0.03);
    expect(rescuedYellow).toBeLessThan(baselineYellow);
  });

  it("preserves genuine chromatic accents (such as red seals on illuminated manuscripts)", async () => {
    const svg = makeSyntheticParchmentSvg(240, 240, true);
    const input = await sharp(Buffer.from(svg)).png().toBuffer();

    const pre = await analyzeAndRescueImageBuffer(input);
    expect(pre.rescued).toBe(true);
    expect(pre.stats.kind).toBe("parchment-monochrome");

    const processed = await processImageToSpectra6(pre.buffer, {
      logicalWidth: 240,
      logicalHeight: 240,
      physicalRotation: 0,
      ditherSettings: resolveDitherSettings({ preset: "auto" }),
    });

    // Check that the seal region at top-right still produces substantial red pixels
    let redCount = 0;
    for (let y = 35; y < 90; y++) {
      for (let x = 155; x < 205; x++) {
        if (processed.logicalIndices[y * 240 + x] === SPECTRA6_COLOR_INDICES.red) {
          redCount++;
        }
      }
    }
    expect(redCount).toBeGreaterThan(40);
  });

  it("leaves healthy colorful photos untouched", async () => {
    const svg = `<svg width="220" height="180" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="220" height="90" fill="#1d4ed8"/>
      <rect x="0" y="90" width="220" height="90" fill="#15803d"/>
      <circle cx="65" cy="55" r="32" fill="#facc15"/>
      <circle cx="155" cy="120" r="35" fill="#dc2626"/>
      <rect x="15" y="135" width="75" height="30" fill="#111827"/>
      <rect x="120" y="20" width="75" height="30" fill="#f8fafc"/>
    </svg>`;
    const input = await sharp(Buffer.from(svg)).png().toBuffer();
    const res = await analyzeAndRescueImageBuffer(input);
    expect(res.stats.kind).toBe("healthy");
    expect(res.rescued).toBe(false);
    expect(res.buffer).toBe(input);
  });

  it("triggers Stage 3 Quality Gate on faded embedded art inside a crisp white editorial page without disturbing typography", async () => {
    // 480x400 white editorial page with black text blocks on the left and a pale sepia drawing box on the right
    const svg = `<svg width="480" height="400" xmlns="http://www.w3.org/2000/svg">
      <rect width="480" height="400" fill="#ffffff"/>
      <rect x="24" y="28" width="180" height="18" fill="#000000"/>
      <rect x="24" y="64" width="170" height="10" fill="#000000"/>
      <rect x="24" y="86" width="185" height="10" fill="#000000"/>
      <rect x="24" y="108" width="150" height="10" fill="#000000"/>
      <rect x="24" y="130" width="160" height="10" fill="#0000FF"/>
      <g transform="translate(240, 40)">
        <rect width="200" height="220" fill="#e4d39c"/>
        <rect x="0" y="0" width="200" height="220" fill="none" stroke="#000000" stroke-width="3"/>
        <circle cx="100" cy="95" r="56" fill="none" stroke="#bfa96c" stroke-width="6"/>
        <circle cx="82" cy="82" r="14" fill="none" stroke="#c7b278" stroke-width="4"/>
        <circle cx="118" cy="82" r="14" fill="none" stroke="#c7b278" stroke-width="4"/>
        <path d="M 35 180 Q 100 115 165 180" fill="none" stroke="#bfa96c" stroke-width="6"/>
        <line x1="30" y1="36" x2="170" y2="36" stroke="#c7b278" stroke-width="4"/>
      </g>
    </svg>`;
    const input = await sharp(Buffer.from(svg)).png().toBuffer();

    const result = await processImageToSpectra6(input, {
      logicalWidth: 480,
      logicalHeight: 400,
      physicalRotation: 0,
      ditherSettings: {
        preset: "editorial-hybrid",
        autoImageRescue: true,
      },
    });

    expect(result.diagnostics?.rescueApplied).toBe(true);
    expect(result.diagnostics?.rescueStage).toBe("post-quality-gate");
    if (
      typeof result.diagnostics?.yellowFloodBefore === "number" &&
      typeof result.diagnostics?.yellowFloodAfter === "number"
    ) {
      expect(result.diagnostics.yellowFloodAfter).toBeLessThan(
        result.diagnostics.yellowFloodBefore
      );
    }

    // Crisp left headline block must stay pure black and surrounding page pure white
    expect(result.logicalIndices[35 * 480 + 60]).toBe(SPECTRA6_COLOR_INDICES.black);
    expect(result.logicalIndices[15 * 480 + 15]).toBe(SPECTRA6_COLOR_INDICES.white);
    expect(result.logicalIndices[134 * 480 + 60]).toBe(SPECTRA6_COLOR_INDICES.blue);
  });
});
