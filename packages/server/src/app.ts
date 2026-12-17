import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";
import type Database from "better-sqlite3";
import { ensureRuntimeDirs, loadConfig, type AppConfig } from "./config.js";
import { openDatabase } from "./db/index.js";
import { HubRepository } from "./db/repositories.js";
import { HtmlRenderer } from "./imaging/htmlRenderer.js";
import { PluginRegistry } from "./plugins/registry.js";
import { registerDeviceApiRoutes } from "./routes/apiDevices.js";
import { registerModuleApiRoutes } from "./routes/apiModules.js";
import { registerScheduleApiRoutes } from "./routes/apiSchedules.js";
import { registerSystemApiRoutes } from "./routes/apiSystem.js";
import { registerDeviceGatewayRoutes } from "./routes/deviceGateway.js";
import { PreRenderWorker } from "./scheduler/preRenderWorker.js";
import { RenderService } from "./scheduler/renderService.js";
import { SecretManager } from "./security/secrets.js";

export interface OpenPaperAppContext {
  app: FastifyInstance;
  cfg: AppConfig;
  db: Database.Database;
  repo: HubRepository;
  registry: PluginRegistry;
  secrets: SecretManager;
  htmlRenderer: HtmlRenderer;
  renderService: RenderService;
  worker: PreRenderWorker;
  close: () => Promise<void>;
}

export async function buildOpenPaperApp(
  overrides: Partial<AppConfig> & { startWorker?: boolean; seedDefaults?: boolean } = {}
): Promise<OpenPaperAppContext> {
  const cfg = loadConfig(overrides);
  ensureRuntimeDirs(cfg);

  const startedAtMs = Date.now();
  const db = openDatabase(cfg.dbPath, overrides.seedDefaults ?? true);
  const secrets = new SecretManager(cfg.configDir, cfg.appSecretKey);
  const repo = new HubRepository(db, secrets);
  repo.pruneSystemLogsOlderThanDays(7);
  const registry = new PluginRegistry();
  const htmlRenderer = new HtmlRenderer(cfg.chromePath);
  const renderService = new RenderService(cfg, repo, registry, secrets, htmlRenderer);
  const worker = new PreRenderWorker(repo, registry, renderService);

  repo.addSystemLog({
    level: "info",
    category: "system",
    message: `OpenPaper Hub v${cfg.version} started`,
    details: {
      timezone: cfg.timezone,
      language: repo.getLanguage(),
      chromeAvailable: htmlRenderer.isAvailable(),
      chromePath: htmlRenderer.getChromePath(),
    },
  });

  const app = Fastify({ logger: false, bodyLimit: 18 * 1024 * 1024 });
  await app.register(cors, { origin: true });

  registerDeviceGatewayRoutes(app, cfg, repo, renderService);
  registerDeviceApiRoutes(app, cfg, repo, renderService);
  registerModuleApiRoutes(app, repo, registry, secrets, renderService);
  registerScheduleApiRoutes(app, repo, renderService);
  registerSystemApiRoutes(
    app,
    cfg,
    repo,
    registry,
    secrets,
    htmlRenderer,
    renderService,
    startedAtMs
  );

  // Serve built React frontend if present
  const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const publicDir = path.join(pkgRoot, "public");
  if (fs.existsSync(publicDir)) {
    await app.register(fastifyStatic, {
      root: publicDir,
      prefix: "/",
      wildcard: false,
    });

    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith("/api/") || req.url.startsWith("/d/")) {
        return reply.code(404).send({ error: "Not found" });
      }
      const indexFile = path.join(publicDir, "index.html");
      if (fs.existsSync(indexFile)) {
        return reply.type("text/html").send(fs.readFileSync(indexFile));
      }
      return reply.code(404).send({ error: "Not found" });
    });
  }

  if (overrides.startWorker !== false) {
    worker.start();
  }

  const close = async () => {
    worker.stop();
    renderService.stop();
    await app.close();
    await htmlRenderer.close();
    await renderService.waitForInFlight();
    db.close();
  };

  return {
    app,
    cfg,
    db,
    repo,
    registry,
    secrets,
    htmlRenderer,
    renderService,
    worker,
    close,
  };
}
