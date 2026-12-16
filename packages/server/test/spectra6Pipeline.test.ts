import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { isValidSpectraIndex, parse4BitBmpHeader } from "../src/imaging/bmpEncoder.js";
import { processImageToSpectra6 } from "../src/imaging/spectra6Pipeline.js";

async function createColorfulTestPng(width: number, height: number): Promise<Buffer> {
  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ff2020"/>
        <stop offset="33%" stop-color="#ffea00"/>
        <stop offset="66%" stop-color="#00c040"/>
        <stop offset="100%" stop-color="#0040ff"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) / 4}" fill="#ffffff"/>
    <rect x="20" y="20" width="80" height="80" fill="#000000"/>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

describe("spectra6Pipeline", () => {
  it("dithers portrait image to valid Spectra-6 indices and 960,118-byte BMP", async () => {
    const src = await createColorfulTestPng(400, 500);
    const res = await processImageToSpectra6(src, {
      logicalWidth: 1200,
      logicalHeight: 1600,
      physicalRotation: 0,
      ditherSettings: { preset: "photo-calibrated" },
    });

    expect(res.logicalIndices.length).toBe(1200 * 1600);
    const seen = new Set<number>();
    for (let i = 0; i < res.logicalIndices.length; i++) {
      seen.add(res.logicalIndices[i]!);
    }
    for (const idx of seen) {
      expect(isValidSpectraIndex(idx)).toBe(true);
    }

    expect(res.bmpBuffer.length).toBe(960118);
    expect(res.etag).toMatch(/^[0-9a-f]{16}$/);

    const simMeta = await sharp(res.simPngBuffer).metadata();
    expect(simMeta.width).toBe(1200);
    expect(simMeta.height).toBe(1600);
  });

  it("handles landscape canvas (1600x1200) rotated 90 CW to physical 1200x1600 BMP", async () => {
    const src = await createColorfulTestPng(600, 450);
    const res = await processImageToSpectra6(src, {
      logicalWidth: 1600,
      logicalHeight: 1200,
      physicalRotation: 90,
      ditherSettings: { preset: "poster-art", algorithm: "atkinson" },
    });

    const simMeta = await sharp(res.simPngBuffer).metadata();
    expect(simMeta.width).toBe(1600);
    expect(simMeta.height).toBe(1200);

    const header = parse4BitBmpHeader(res.bmpBuffer);
    expect(header.width).toBe(1200);
    expect(header.rawHeight).toBe(-1600);
    expect(res.bmpBuffer.length).toBe(960118);
  });
});
