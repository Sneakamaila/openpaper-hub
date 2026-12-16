import { describe, expect, it } from "vitest";
import { DISPLAY_PROFILES } from "@openpaper/shared";
import {
  BMP_HEADER_SIZE,
  encode4BitBmp,
  parse4BitBmpHeader,
  rotateColorIndices,
} from "../src/imaging/bmpEncoder.js";

describe("bmpEncoder", () => {
  it("encodes valid 4-bit top-down BMP for epd13 (1200x1600)", () => {
    const profile = DISPLAY_PROFILES.epd13;
    const indices = new Uint8Array(profile.physicalWidth * profile.physicalHeight);
    indices[0] = 3; // Red
    indices[1] = 1; // Blue
    indices[2] = 5; // Yellow
    indices[3] = 2; // Green

    const bmp = encode4BitBmp(indices, profile.physicalWidth, profile.physicalHeight);
    expect(bmp.length).toBe(profile.bmpTotalBytes); // 960,118 bytes

    const header = parse4BitBmpHeader(bmp);
    expect(header.magic).toBe("BM");
    expect(header.fileSize).toBe(960118);
    expect(header.pixelOffset).toBe(BMP_HEADER_SIZE);
    expect(header.dibSize).toBe(40);
    expect(header.width).toBe(1200);
    expect(header.rawHeight).toBe(-1600);
    expect(header.topDown).toBe(true);
    expect(header.bpp).toBe(4);
    expect(header.compression).toBe(0);
    expect(header.imageSize).toBe(960000);
    expect(header.colorsUsed).toBe(16);

    // Check firmware palette indices 0,1,2,3,5,6
    expect(header.palette[0]).toEqual({ index: 0, r: 0, g: 0, b: 0 });
    expect(header.palette[1]).toEqual({ index: 1, r: 0, g: 0, b: 255 });
    expect(header.palette[2]).toEqual({ index: 2, r: 0, g: 255, b: 0 });
    expect(header.palette[3]).toEqual({ index: 3, r: 255, g: 0, b: 0 });
    expect(header.palette[5]).toEqual({ index: 5, r: 255, g: 255, b: 0 });
    expect(header.palette[6]).toEqual({ index: 6, r: 255, g: 255, b: 255 });

    // Check nibble packing: pixel 0 high nibble, pixel 1 low nibble
    expect(bmp[BMP_HEADER_SIZE]).toBe((3 << 4) | 1);
    expect(bmp[BMP_HEADER_SIZE + 1]).toBe((5 << 4) | 2);
  });

  it("encodes valid 4-bit top-down BMP for epd7 (800x480)", () => {
    const profile = DISPLAY_PROFILES.epd7;
    const indices = new Uint8Array(profile.physicalWidth * profile.physicalHeight).fill(6);
    const bmp = encode4BitBmp(indices, profile.physicalWidth, profile.physicalHeight);

    expect(bmp.length).toBe(192118);
    const header = parse4BitBmpHeader(bmp);
    expect(header.width).toBe(800);
    expect(header.rawHeight).toBe(-480);
    expect(bmp[BMP_HEADER_SIZE]).toBe((6 << 4) | 6);
  });

  it("rotates pixel indices clockwise by 90, 180, and 270 degrees accurately", () => {
    // 3x2 grid:
    // [1, 2, 3]
    // [4, 5, 6]
    const src = new Uint8Array([1, 2, 3, 4, 5, 6]);

    const r90 = rotateColorIndices(src, 3, 2, 90);
    expect(r90.width).toBe(2);
    expect(r90.height).toBe(3);
    // Expected 2x3:
    // [4, 1]
    // [5, 2]
    // [6, 3]
    expect(Array.from(r90.data)).toEqual([4, 1, 5, 2, 6, 3]);

    const r270 = rotateColorIndices(src, 3, 2, 270);
    expect(r270.width).toBe(2);
    expect(r270.height).toBe(3);
    // Expected 2x3:
    // [3, 6]
    // [2, 5]
    // [1, 4]
    expect(Array.from(r270.data)).toEqual([3, 6, 2, 5, 1, 4]);

    const r180 = rotateColorIndices(src, 3, 2, 180);
    expect(Array.from(r180.data)).toEqual([6, 5, 4, 3, 2, 1]);
  });
});
