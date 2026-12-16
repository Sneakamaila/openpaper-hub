import {
  SPECTRA6_COLOR_INDICES,
  type PhysicalRotation,
  type SpectraColorIndex,
} from "@openpaper/shared";

export const BMP_HEADER_SIZE = 118; // 14 (File) + 40 (DIB) + 64 (16-color BGRA palette)

const VALID_SPECTRA_INDICES = new Set<number>([
  SPECTRA6_COLOR_INDICES.black,
  SPECTRA6_COLOR_INDICES.blue,
  SPECTRA6_COLOR_INDICES.green,
  SPECTRA6_COLOR_INDICES.red,
  SPECTRA6_COLOR_INDICES.yellow,
  SPECTRA6_COLOR_INDICES.white,
]);

export function isValidSpectraIndex(idx: number): idx is SpectraColorIndex {
  return VALID_SPECTRA_INDICES.has(idx);
}

/**
 * Rotates a flat row-major array of pixel color indices clockwise by 0, 90, 180, or 270 degrees.
 */
export function rotateColorIndices(
  src: Uint8Array,
  srcW: number,
  srcH: number,
  rotation: PhysicalRotation
): { data: Uint8Array; width: number; height: number } {
  if (rotation === 0) {
    return { data: new Uint8Array(src), width: srcW, height: srcH };
  }

  if (rotation === 180) {
    const dst = new Uint8Array(srcW * srcH);
    for (let y = 0; y < srcH; y++) {
      const dstY = srcH - 1 - y;
      for (let x = 0; x < srcW; x++) {
        dst[dstY * srcW + (srcW - 1 - x)] = src[y * srcW + x]!;
      }
    }
    return { data: dst, width: srcW, height: srcH };
  }

  const dstW = srcH;
  const dstH = srcW;
  const dst = new Uint8Array(dstW * dstH);

  if (rotation === 90) {
    for (let y = 0; y < srcH; y++) {
      const dstX = srcH - 1 - y;
      for (let x = 0; x < srcW; x++) {
        const dstY = x;
        dst[dstY * dstW + dstX] = src[y * srcW + x]!;
      }
    }
  } else {
    // 270 CW (90 CCW)
    for (let y = 0; y < srcH; y++) {
      const dstX = y;
      for (let x = 0; x < srcW; x++) {
        const dstY = srcW - 1 - x;
        dst[dstY * dstW + dstX] = src[y * srcW + x]!;
      }
    }
  }

  return { data: dst, width: dstW, height: dstH };
}

/**
 * Packs flat pixel indices (1 byte per pixel) into 4-bit BMP row-major nibbles.
 * Even x occupies the high nibble (<< 4), odd x occupies the low nibble (& 0x0f),
 * padded to 4-byte BMP row boundaries if needed.
 */
export function packIndicesTo4BitRows(
  indices: Uint8Array,
  width: number,
  height: number
): Uint8Array {
  if (indices.length !== width * height) {
    throw new Error(`Expected ${width * height} pixel indices, got ${indices.length}`);
  }
  const stride = Math.ceil((width * 4) / 32) * 4;
  const output = new Uint8Array(stride * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * stride;
    const srcOffset = y * width;
    for (let x = 0; x < width; x++) {
      const idx = indices[srcOffset + x]! & 0x0f;
      const byteIdx = rowOffset + (x >> 1);
      if ((x & 1) === 0) {
        output[byteIdx] = idx << 4;
      } else {
        output[byteIdx]! |= idx;
      }
    }
  }

  return output;
}

/**
 * Encodes a 4-bit top-down Windows BMP matching paperlesspaper-firmware-offline's
 * fast-path (`bpp == 4 && topDown && width == EPD_WIDTH && height == EPD_HEIGHT`).
 */
export function encode4BitBmp(
  indices: Uint8Array,
  width: number,
  height: number
): Buffer {
  const pixelBytes = packIndicesTo4BitRows(indices, width, height);
  const bufferSize = pixelBytes.length;
  const fileSize = BMP_HEADER_SIZE + bufferSize;
  const buf = Buffer.alloc(fileSize);

  // BITMAPFILEHEADER (14 bytes)
  buf.writeUInt8(0x42, 0); // 'B'
  buf.writeUInt8(0x4d, 1); // 'M'
  buf.writeUInt32LE(fileSize, 2);
  buf.writeUInt32LE(0, 6); // reserved
  buf.writeUInt32LE(BMP_HEADER_SIZE, 10);

  // BITMAPINFOHEADER (40 bytes)
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(-height, 22); // negative = top-down row order
  buf.writeUInt16LE(1, 26); // planes
  buf.writeUInt16LE(4, 28); // bits per pixel
  buf.writeUInt32LE(0, 30); // BI_RGB (uncompressed)
  buf.writeUInt32LE(bufferSize, 34);
  buf.writeInt32LE(2835, 38); // ~72 DPI X
  buf.writeInt32LE(2835, 42); // ~72 DPI Y
  buf.writeUInt32LE(16, 46); // colors used
  buf.writeUInt32LE(16, 50); // important colors

  // 16-entry BGRA color table matching firmware acep_palette
  const paletteOffset = 54;
  for (let i = 0; i < 16; i++) {
    let r = 0;
    let g = 0;
    let b = 0;

    if (i === 1) b = 255; // Blue
    if (i === 2) g = 255; // Green
    if (i === 3) r = 255; // Red
    if (i === 5) {
      r = 255;
      g = 255; // Yellow
    }
    if (i === 6) {
      r = 255;
      g = 255;
      b = 255; // White
    }

    const p = paletteOffset + i * 4;
    buf.writeUInt8(b, p + 0);
    buf.writeUInt8(g, p + 1);
    buf.writeUInt8(r, p + 2);
    buf.writeUInt8(0, p + 3);
  }

  Buffer.from(pixelBytes.buffer, pixelBytes.byteOffset, pixelBytes.byteLength).copy(
    buf,
    BMP_HEADER_SIZE
  );

  return buf;
}

export interface ParsedBmpHeader {
  magic: string;
  fileSize: number;
  pixelOffset: number;
  dibSize: number;
  width: number;
  rawHeight: number;
  height: number;
  topDown: boolean;
  bpp: number;
  compression: number;
  imageSize: number;
  colorsUsed: number;
  palette: Array<{ index: number; r: number; g: number; b: number }>;
}

export function parse4BitBmpHeader(buf: Buffer): ParsedBmpHeader {
  if (buf.length < BMP_HEADER_SIZE) {
    throw new Error(`BMP buffer too small (${buf.length} bytes)`);
  }
  const magic = buf.subarray(0, 2).toString("ascii");
  const fileSize = buf.readUInt32LE(2);
  const pixelOffset = buf.readUInt32LE(10);
  const dibSize = buf.readUInt32LE(14);
  const width = buf.readInt32LE(18);
  const rawHeight = buf.readInt32LE(22);
  const bpp = buf.readUInt16LE(28);
  const compression = buf.readUInt32LE(30);
  const imageSize = buf.readUInt32LE(34);
  const colorsUsed = buf.readUInt32LE(46);

  const palette: ParsedBmpHeader["palette"] = [];
  for (let i = 0; i < 16; i++) {
    const p = 54 + i * 4;
    palette.push({
      index: i,
      b: buf.readUInt8(p),
      g: buf.readUInt8(p + 1),
      r: buf.readUInt8(p + 2),
    });
  }

  return {
    magic,
    fileSize,
    pixelOffset,
    dibSize,
    width,
    rawHeight,
    height: Math.abs(rawHeight),
    topDown: rawHeight < 0,
    bpp,
    compression,
    imageSize,
    colorsUsed,
    palette,
  };
}
