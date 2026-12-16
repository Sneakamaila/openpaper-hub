import fs from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import type { SystemInfoDto } from "@openpaper/shared";
import type { AppConfig } from "../config.js";
import type { HtmlRenderer } from "../imaging/htmlRenderer.js";
import type { PluginRegistry } from "../plugins/registry.js";

function listMediaSubdirs(rootDir: string, maxDepth = 3): string[] {
  if (!fs.existsSync(rootDir)) return [];
  const resolvedRoot = path.resolve(rootDir);
  const dirs: string[] = [""];

  const walk = (dir: string, rel: string, depth: number) => {
    if (depth >= maxDepth) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith(".") || entry.name === "@eaDir") {
        continue;
      }
      const nextRel = rel ? `${rel}/${entry.name}` : entry.name;
      dirs.push(nextRel);
      walk(path.join(dir, entry.name), nextRel, depth + 1);
    }
  };

  walk(resolvedRoot, "", 0);
  return dirs.sort();
}

export function registerSystemApiRoutes(
  app: FastifyInstance,
  cfg: AppConfig,
  registry: PluginRegistry,
  htmlRenderer: HtmlRenderer,
  startedAtMs: number
): void {
  app.get("/api/health", async () => {
    return {
      status: "ok",
      version: cfg.version,
      uptimeSeconds: Math.round((Date.now() - startedAtMs) / 1000),
    };
  });

  app.get("/api/system/info", async (): Promise<SystemInfoDto> => {
    return {
      version: cfg.version,
      timezone: cfg.timezone,
      port: cfg.port,
      publicBaseUrl: cfg.publicBaseUrl,
      configDir: cfg.configDir,
      mediaDir: cfg.mediaDir,
      chromeAvailable: htmlRenderer.isAvailable(),
      chromePath: htmlRenderer.getChromePath(),
      uptimeSeconds: Math.round((Date.now() - startedAtMs) / 1000),
      plugins: registry.listManifests(),
    };
  });

  app.get("/api/system/media-dirs", async () => {
    return {
      mediaDir: cfg.mediaDir,
      exists: fs.existsSync(cfg.mediaDir),
      folders: listMediaSubdirs(cfg.mediaDir),
    };
  });
}
