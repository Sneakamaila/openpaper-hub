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
    headers?: Record<string, string>;
    bypassDiskCache?: boolean;
    format?: "jpeg" | "png";
  }
): Promise<string | null> {
  if (!url || !url.startsWith("http")) return null;
  const {
    maxWidth,
    maxHeight,
    cacheRoot,
    cacheKey,
    timeoutMs = 12_000,
    headers,
    bypassDiskCache = false,
    format = "jpeg",
  } = options;

  try {
    const ext = format === "png" ? "png" : "jpg";
    const mime = format === "png" ? "image/png" : "image/jpeg";
    let cacheFile: string | null = null;

    if (!bypassDiskCache) {
      fs.mkdirSync(cacheRoot, { recursive: true });
      const hash = crypto
        .createHash("sha256")
        .update(`${cacheKey ?? url}:${maxWidth}x${maxHeight}:${format}`)
        .digest("hex")
        .slice(0, 24);
      cacheFile = path.join(cacheRoot, `img-${hash}.${ext}`);

      if (fs.existsSync(cacheFile)) {
        const stat = fs.statSync(cacheFile);
        if (Date.now() - stat.mtimeMs < IMAGE_CACHE_TTL_MS && stat.size > 128) {
          const buf = fs.readFileSync(cacheFile);
          return `data:${mime};base64,${buf.toString("base64")}`;
        }
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let rawBuf: Buffer;
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": USER_AGENT,
          ...(headers ?? {}),
        },
      });
      if (!res.ok) return null;
      rawBuf = Buffer.from(await res.arrayBuffer());
    } finally {
      clearTimeout(timer);
    }

    if (rawBuf.length < 128) return null;
    const pipeline = sharp(rawBuf)
      .rotate()
      .resize(maxWidth, maxHeight, { fit: "inside", withoutEnlargement: true });
    const processed =
      format === "png"
        ? await pipeline.png({ compressionLevel: 6 }).toBuffer()
        : await pipeline.jpeg({ quality: 88 }).toBuffer();

    if (!bypassDiskCache && cacheFile) {
      const tmpFile = `${cacheFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmpFile, processed);
      fs.renameSync(tmpFile, cacheFile);
    }

    return `data:${mime};base64,${processed.toString("base64")}`;
  } catch {
    return null;
  }
}
