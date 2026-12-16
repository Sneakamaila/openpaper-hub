import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { APP_VERSION } from "@openpaper/shared";

export const USER_AGENT = `OpenPaperHub/${APP_VERSION} (+https://github.com/Sneakamaila/openpaper-hub)`;

export async function fetchTextWithTimeout(
  url: string,
  timeoutMs = 12_000,
  accept?: string,
  headers?: Record<string, string>
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        ...(accept ? { Accept: accept } : {}),
        ...(headers ?? {}),
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} (${url})`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 12_000,
  headers?: Record<string, string>
): Promise<T> {
  const text = await fetchTextWithTimeout(url, timeoutMs, "application/json", headers);
  return JSON.parse(text) as T;
}

interface CacheEnvelope<T> {
  cachedAt: string;
  data: T;
}

export async function cachedPluginData<T>(
  cacheRoot: string,
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<{ data: T; fromStaleCache: boolean }> {
  fs.mkdirSync(cacheRoot, { recursive: true });
  const hash = crypto.createHash("sha256").update(key).digest("hex").slice(0, 24);
  const safePrefix = key.replace(/[^a-z0-9_-]/gi, "_").slice(0, 32);
  const filePath = path.join(cacheRoot, `${safePrefix}-${hash}.json`);

  let existing: CacheEnvelope<T> | null = null;
  if (fs.existsSync(filePath)) {
    try {
      existing = JSON.parse(fs.readFileSync(filePath, "utf8")) as CacheEnvelope<T>;
      const ageMs = Date.now() - new Date(existing.cachedAt).getTime();
      if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < ttlMs) {
        return { data: existing.data, fromStaleCache: false };
      }
    } catch {
      existing = null;
    }
  }

  try {
    const fresh = await fetcher();
    const env: CacheEnvelope<T> = { cachedAt: new Date().toISOString(), data: fresh };
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(env));
    fs.renameSync(tmpPath, filePath);
    return { data: fresh, fromStaleCache: false };
  } catch (err) {
    if (existing) {
      return { data: existing.data, fromStaleCache: true };
    }
    throw err;
  }
}
