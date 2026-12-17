import type { FastifyInstance } from "fastify";
import {
  DitherSettingsSchema,
  DisplayModelSchema,
  ModuleInstanceCreateSchema,
  ModuleInstanceUpdateSchema,
  OrientationModeSchema,
  resolveDitherSettings,
} from "@openpaper/shared";
import { z } from "zod";
import type { HubRepository } from "../db/repositories.js";
import type { PluginRegistry } from "../plugins/registry.js";
import type { RenderService } from "../scheduler/renderService.js";
import type { SecretManager } from "../security/secrets.js";

const ModulePreviewSchema = z.object({
  pluginId: z.string().min(1),
  instanceId: z.string().optional(),
  instanceName: z.string().optional(),
  config: z.record(z.unknown()).optional(),
  ditherSettings: DitherSettingsSchema.partial().optional(),
  model: DisplayModelSchema.optional(),
  orientationMode: OrientationModeSchema.optional(),
});

export function registerModuleApiRoutes(
  app: FastifyInstance,
  repo: HubRepository,
  registry: PluginRegistry,
  secrets: SecretManager,
  renderService: RenderService
): void {
  const refreshAffectedDevices = async () => {
    for (const dev of repo.listDeviceRows()) {
      const devCache = repo.getRenderCache(dev.id);
      if (!devCache || devCache.module_instance_id === null) {
        const plan = renderService.getActivePlanForDevice(dev);
        const modRow = plan.selection.moduleInstanceId
          ? repo.getModuleInstanceRow(plan.selection.moduleInstanceId)
          : null;
        if (!modRow || !modRow.enabled) {
          await renderService.ensureDeviceRendered(dev.id, !devCache).catch(() => undefined);
        } else {
          setImmediate(() => {
            void renderService.ensureDeviceRendered(dev.id, true).catch(() => undefined);
          });
        }
      }
    }
  };

  app.get("/api/modules", async () => {
    return repo.listModuleInstanceRows().map((row) => {
      const plugin = registry.get(row.plugin_id);
      const dto = repo.rowToModuleDto(row);
      if (plugin) {
        dto.config = secrets.maskPluginConfig(dto.config, plugin.manifest.fields);
      }
      return dto;
    });
  });

  app.post("/api/modules", async (req, reply) => {
    const parsed = ModuleInstanceCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const plugin = registry.get(parsed.data.pluginId);
    if (!plugin) {
      return reply.code(404).send({ error: `Plugin '${parsed.data.pluginId}' nicht gefunden` });
    }

    const encrypted = secrets.mergeAndEncryptPluginConfig(
      {},
      parsed.data.config,
      plugin.manifest.fields
    );
    const decryptedCheck = secrets.decryptPluginConfig(encrypted, plugin.manifest.fields);
    const validated = plugin.configSchema.safeParse(decryptedCheck);
    if (!validated.success) {
      return reply.code(400).send({ error: validated.error.flatten() });
    }

    const dither = resolveDitherSettings({
      preset: plugin.manifest.recommendedPreset,
      ...parsed.data.ditherSettings,
    });

    const hadModulesBefore = repo.listModuleInstanceRows().length > 0;
    const created = repo.createModuleInstance(parsed.data, encrypted, dither);
    repo.addSystemLog({
      level: "info",
      category: "module",
      message: `Module instance created: ${created.name} (${created.plugin_id})`,
      details: { moduleInstanceId: created.id },
    });

    // Trigger non-blocking initial render/standby refresh when coming from a 0-module empty state
    if (!hadModulesBefore) {
      for (const dev of repo.listDeviceRows()) {
        const cache = repo.getRenderCache(dev.id);
        if (!cache || cache.module_instance_id === null) {
          setImmediate(() => {
            void renderService.ensureDeviceRendered(dev.id, true).catch(() => undefined);
          });
        }
      }
    }

    const dto = repo.rowToModuleDto(created);
    dto.config = secrets.maskPluginConfig(dto.config, plugin.manifest.fields);
    return reply.code(201).send(dto);
  });

  app.patch<{ Params: { id: string } }>("/api/modules/:id", async (req, reply) => {
    const existing = repo.getModuleInstanceRow(req.params.id);
    if (!existing) return reply.code(404).send({ error: "Modul nicht gefunden" });

    const parsed = ModuleInstanceUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const plugin = registry.get(existing.plugin_id);
    if (!plugin) return reply.code(404).send({ error: "Plugin nicht gefunden" });

    const existingDto = repo.rowToModuleDto(existing);
    const encrypted = parsed.data.config
      ? secrets.mergeAndEncryptPluginConfig(
          existingDto.config,
          parsed.data.config,
          plugin.manifest.fields
        )
      : existingDto.config;

    const decryptedCheck = secrets.decryptPluginConfig(encrypted, plugin.manifest.fields);
    const validated = plugin.configSchema.safeParse(decryptedCheck);
    if (!validated.success) {
      return reply.code(400).send({ error: validated.error.flatten() });
    }

    const dither = resolveDitherSettings({
      ...existingDto.ditherSettings,
      ...parsed.data.ditherSettings,
    });

    const updated = repo.updateModuleInstance(existing.id, parsed.data, encrypted, dither)!;
    repo.invalidateRenderCachesUsingModule(updated.id);
    await refreshAffectedDevices();
    repo.addSystemLog({
      level: "info",
      category: "module",
      message: `Module instance updated: ${updated.name} (${updated.plugin_id})`,
      details: { moduleInstanceId: updated.id },
    });

    const dto = repo.rowToModuleDto(updated);
    dto.config = secrets.maskPluginConfig(dto.config, plugin.manifest.fields);
    return dto;
  });

  app.delete<{ Params: { id: string } }>("/api/modules/:id", async (req, reply) => {
    const existing = repo.getModuleInstanceRow(req.params.id);
    const ok = repo.deleteModuleInstance(req.params.id);
    if (!ok) return reply.code(404).send({ error: "Modul nicht gefunden" });
    await refreshAffectedDevices();
    repo.addSystemLog({
      level: "info",
      category: "module",
      message: `Module instance deleted: ${existing?.name ?? req.params.id} (${existing?.plugin_id ?? "?"})`,
    });
    return { deleted: true };
  });

  app.post("/api/modules/preview", async (req, reply) => {
    const parsed = ModulePreviewSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    return renderService.renderAdHocModulePreview(parsed.data);
  });

  app.post<{ Params: { id: string } }>("/api/modules/:id/sync", async (req, reply) => {
    try {
      const result = await renderService.syncModuleInstance(req.params.id);
      return result;
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : "Synchronisation fehlgeschlagen",
      });
    }
  });
}
