import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { USER_AGENT } from "./httpCache.js";

const IMAGE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export async function fetchImageAsDataUri(
  url: string,
  options: {
    maxWidth: number;
    maxHeight: number;
    cacheRoot: string;
    cacheKey?: string;
    timeoutMs?: number;
  }
): Promise<string | null> {
  if (!url || !url.startsWith("http")) return null;
  const { maxWidth, maxHeight, cacheRoot, cacheKey, timeoutMs = 12_000 } = options;

  try {
    fs.mkdirSync(cacheRoot, { recursive: true });
    const hash = crypto
      .createHash("sha256")
      .update(`${cacheKey ?? url}:${maxWidth}x${maxHeight}`)
      .digest("hex")
      .slice(0, 24);
    const cacheFile = path.join(cacheRoot, `img-${hash}.jpg`);

    if (fs.existsSync(cacheFile)) {
      const stat = fs.statSync(cacheFile);
      if (Date.now() - stat.mtimeMs < IMAGE_CACHE_TTL_MS && stat.size > 128) {
        const buf = fs.readFileSync(cacheFile);
        return `data:image/jpeg;base64,${buf.toString("base64")}`;
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let rawBuf: Buffer;
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { "User-Agent": USER_AGENT },
      });
      if (!res.ok) return null;
      rawBuf = Buffer.from(await res.arrayBuffer());
    } finally {
      clearTimeout(timer);
    }

    if (rawBuf.length < 128) return null;
    const processed = await sharp(rawBuf)
      .rotate()
      .resize(maxWidth, maxHeight, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toBuffer();

    const tmpFile = `${cacheFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, processed);
    fs.renameSync(tmpFile, cacheFile);

    return `data:image/jpeg;base64,${processed.toString("base64")}`;
  } catch {
    return null;
  }
}
