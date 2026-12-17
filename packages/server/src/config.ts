import fs from "node:fs";
import path from "node:path";
import { APP_VERSION } from "@openpaper/shared";

export interface AppConfig {
  port: number;
  host: string;
  timezone: string;
  configDir: string;
  cacheDir: string;
  rendersDir: string;
  gphotosCacheDir: string;
  pluginCacheDir: string;
  quickSendDir: string;
  dbPath: string;
  mediaDir: string;
  publicBaseUrl: string;
  chromePath: string | null;
  appSecretKey: string | null;
  version: string;
}

export function detectChromePath(explicit?: string): string | null {
  const candidates = [
    explicit?.trim(),
    process.env.CHROME_PATH?.trim(),
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
  ].filter((v): v is string => Boolean(v));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const configDir = path.resolve(overrides.configDir ?? process.env.CONFIG_DIR ?? "./local-config");
  const cacheDir = path.join(configDir, "cache");
  const rendersDir = path.join(cacheDir, "renders");
  const gphotosCacheDir = path.join(cacheDir, "gphotos");
  const pluginCacheDir = path.join(cacheDir, "plugins");
  const quickSendDir = path.join(configDir, "quick-send");
  const dbPath = overrides.dbPath ?? path.join(configDir, "data.db");
  const mediaDir = path.resolve(overrides.mediaDir ?? process.env.MEDIA_DIR ?? "./local-media");

  const portRaw = overrides.port ?? Number(process.env.PORT ?? "8765");
  const port = Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 8765;

  return {
    port,
    host: overrides.host ?? process.env.HOST ?? "0.0.0.0",
    timezone: overrides.timezone ?? process.env.TZ ?? "Europe/Berlin",
    configDir,
    cacheDir,
    rendersDir,
    gphotosCacheDir,
    pluginCacheDir,
    quickSendDir,
    dbPath,
    mediaDir,
    publicBaseUrl: (overrides.publicBaseUrl ?? process.env.PUBLIC_BASE_URL ?? `http://localhost:${port}`).replace(/\/+$/, ""),
    chromePath: overrides.chromePath !== undefined ? overrides.chromePath : detectChromePath(),
    appSecretKey: overrides.appSecretKey ?? (process.env.APP_SECRET_KEY?.trim() || null),
    version: APP_VERSION,
  };
}

export function ensureRuntimeDirs(cfg: AppConfig): void {
  fs.mkdirSync(cfg.configDir, { recursive: true });
  fs.mkdirSync(cfg.cacheDir, { recursive: true });
  fs.mkdirSync(cfg.rendersDir, { recursive: true });
  fs.mkdirSync(cfg.gphotosCacheDir, { recursive: true });
  fs.mkdirSync(cfg.pluginCacheDir, { recursive: true });
  fs.mkdirSync(cfg.quickSendDir, { recursive: true });
}
