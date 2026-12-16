import fs from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import {
  AppLanguageSchema,
  RECENT_CHANGELOG,
  SystemSettingsUpdateSchema,
  type SystemInfoDto,
} from "@openpaper/shared";
import type { AppConfig } from "../config.js";
import type { HubRepository } from "../db/repositories.js";
import type { HtmlRenderer } from "../imaging/htmlRenderer.js";
import type { PluginRegistry } from "../plugins/registry.js";
import type { RenderService } from "../scheduler/renderService.js";
import type { SecretManager } from "../security/secrets.js";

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
  repo: HubRepository,
  registry: PluginRegistry,
  secrets: SecretManager,
  htmlRenderer: HtmlRenderer,
  renderService: RenderService,
  startedAtMs: number
): void {
  app.get("/api/health", async () => {
    return {
      status: "ok",
      version: cfg.version,
      uptimeSeconds: Math.round((Date.now() - startedAtMs) / 1000),
    };
  });

  app.get<{ Querystring: { lang?: string } }>("/api/system/info", async (req): Promise<SystemInfoDto> => {
    const persistedLang = repo.getLanguage();
    const parsedLang = AppLanguageSchema.safeParse(req.query?.lang);
    const pluginLang = parsedLang.success ? parsedLang.data : persistedLang;

    return {
      version: cfg.version,
      language: persistedLang,
      timezone: cfg.timezone,
      port: cfg.port,
      publicBaseUrl: cfg.publicBaseUrl,
      configDir: cfg.configDir,
      mediaDir: cfg.mediaDir,
      chromeAvailable: htmlRenderer.isAvailable(),
      chromePath: htmlRenderer.getChromePath(),
      uptimeSeconds: Math.round((Date.now() - startedAtMs) / 1000),
      plugins: registry.listManifests(pluginLang),
      changelog: RECENT_CHANGELOG.slice(0, 3),
    };
  });

  app.put("/api/system/settings", async (req, reply) => {
    const parsed = SystemSettingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const previous = repo.getLanguage();
    const language = repo.setLanguage(parsed.data.language);
    repo.invalidateAllRenderCaches();

    repo.addSystemLog({
      level: "info",
      category: "system",
      message: `System language updated: ${previous.toUpperCase()} -> ${language.toUpperCase()}`,
      details: { previous, language },
    });

    // Re-render all frames in the background so devices immediately receive localized artwork
    const devices = repo.listDeviceRows();
    setImmediate(() => {
      for (const dev of devices) {
        void renderService.ensureDeviceRendered(dev.id, true).catch((err) => {
          repo.addSystemLog({
            level: "error",
            category: "render",
            deviceId: dev.id,
            message: `Background re-render failed after language switch for ${dev.name}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          });
        });
      }
    });

    return { language, updated: true };
  });

  app.get<{
    Querystring: { level?: string; category?: string; search?: string; limit?: string };
  }>("/api/system/logs", async (req) => {
    const rawLimit = req.query?.limit ? Number.parseInt(req.query.limit, 10) : 250;
    return repo.querySystemLogs({
      level: req.query?.level,
      category: req.query?.category,
      search: req.query?.search,
      limit: Number.isFinite(rawLimit) ? rawLimit : 250,
    });
  });

  app.get("/api/system/media-dirs", async () => {
    return {
      mediaDir: cfg.mediaDir,
      exists: fs.existsSync(cfg.mediaDir),
      folders: listMediaSubdirs(cfg.mediaDir),
    };
  });

  app.get("/api/system/export", async (_req, reply) => {
    const devices = repo.listDeviceRows();
    const modules = repo.listModuleInstanceRows().map((row) => {
      const plugin = registry.get(row.plugin_id);
      const dto = repo.rowToModuleDto(row);
      if (plugin) {
        dto.config = secrets.maskPluginConfig(dto.config, plugin.manifest.fields);
      }
      return dto;
    });
    const schedules = devices.flatMap((d) => repo.listScheduleRulesForDevice(d.id));
    const dateSlug = new Date().toISOString().slice(0, 10);

    reply.header(
      "Content-Disposition",
      `attachment; filename="openpaper-hub-backup-${dateSlug}.json"`
    );
    return {
      exportedAt: new Date().toISOString(),
      version: cfg.version,
      language: repo.getLanguage(),
      timezone: cfg.timezone,
      devices: devices.map((row) => repo.toDeviceDto(row)),
      modules,
      schedules,
    };
  });
}
