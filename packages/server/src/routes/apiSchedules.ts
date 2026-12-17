import type { FastifyInstance } from "fastify";
import { ScheduleRuleCreateSchema, ScheduleRuleUpdateSchema } from "@openpaper/shared";
import type { HubRepository } from "../db/repositories.js";
import type { RenderService } from "../scheduler/renderService.js";

export function registerScheduleApiRoutes(
  app: FastifyInstance,
  repo: HubRepository,
  renderService: RenderService
): void {
  const validateModuleIds = (ids: string[]): string | null => {
    for (const mid of ids) {
      if (!repo.getModuleInstanceRow(mid)) {
        return mid;
      }
    }
    return null;
  };

  const refreshDeviceAfterScheduleChange = async (deviceId: string) => {
    repo.invalidateDeviceRenderCache(deviceId);
    const devRow = repo.getDeviceRowById(deviceId);
    const plan = devRow ? renderService.getActivePlanForDevice(devRow) : null;
    const activeMod = plan?.selection.moduleInstanceId
      ? repo.getModuleInstanceRow(plan.selection.moduleInstanceId)
      : null;
    if (!activeMod || !activeMod.enabled) {
      await renderService.ensureDeviceRendered(deviceId, true).catch(() => undefined);
    } else {
      setImmediate(() => {
        void renderService.ensureDeviceRendered(deviceId, true).catch(() => undefined);
      });
    }
  };

  app.get<{ Params: { deviceId: string } }>(
    "/api/devices/:deviceId/schedules",
    async (req, reply) => {
      const dev = repo.getDeviceRowById(req.params.deviceId);
      if (!dev) return reply.code(404).send({ error: "Gerät nicht gefunden" });
      return repo.listScheduleRulesForDevice(dev.id);
    }
  );

  app.post("/api/schedules", async (req, reply) => {
    const parsed = ScheduleRuleCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const dev = repo.getDeviceRowById(parsed.data.deviceId);
    if (!dev) return reply.code(404).send({ error: "Gerät nicht gefunden" });

    const ids =
      parsed.data.moduleInstanceIds && parsed.data.moduleInstanceIds.length > 0
        ? parsed.data.moduleInstanceIds
        : parsed.data.moduleInstanceId
          ? [parsed.data.moduleInstanceId]
          : [];
    const missingId = validateModuleIds(ids);
    if (ids.length === 0 || missingId) {
      return reply.code(404).send({ error: `Modul nicht gefunden (${missingId ?? "empty"})` });
    }

    const created = repo.createScheduleRule(parsed.data);
    repo.invalidateDeviceRenderCache(dev.id);
    setImmediate(() => {
      void renderService.ensureDeviceRendered(dev.id, true).catch(() => undefined);
    });
    repo.addSystemLog({
      level: "info",
      category: "schedule",
      deviceId: dev.id,
      message: `Schedule rule created: ${created.name} (${created.moduleInstanceIds.length} module(s), ${created.rotationMode}, ${created.startTime}-${created.endTime}, Prio ${created.priority})`,
      details: { ruleId: created.id, moduleCount: created.moduleInstanceIds.length },
    });
    return reply.code(201).send(created);
  });

  app.patch<{ Params: { id: string } }>("/api/schedules/:id", async (req, reply) => {
    const parsed = ScheduleRuleUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const idsToCheck =
      parsed.data.moduleInstanceIds && parsed.data.moduleInstanceIds.length > 0
        ? parsed.data.moduleInstanceIds
        : parsed.data.moduleInstanceId
          ? [parsed.data.moduleInstanceId]
          : null;
    if (idsToCheck) {
      const missingId = validateModuleIds(idsToCheck);
      if (missingId) {
        return reply.code(404).send({ error: `Modul nicht gefunden (${missingId})` });
      }
    }

    const updated = repo.updateScheduleRule(req.params.id, parsed.data);
    if (!updated) return reply.code(404).send({ error: "Regel nicht gefunden" });
    await refreshDeviceAfterScheduleChange(updated.deviceId);
    repo.addSystemLog({
      level: "info",
      category: "schedule",
      deviceId: updated.deviceId,
      message: `Schedule rule updated: ${updated.name} (${updated.moduleInstanceIds.length} module(s), ${updated.enabled ? "active" : "paused"})`,
      details: { ruleId: updated.id, moduleCount: updated.moduleInstanceIds.length },
    });
    return updated;
  });

  app.post<{ Params: { id: string } }>("/api/schedules/:id/advance", async (req, reply) => {
    const existing = repo.getScheduleRule(req.params.id);
    if (!existing) return reply.code(404).send({ error: "Regel nicht gefunden" });
    if (existing.moduleInstanceIds.length < 2) {
      return reply
        .code(400)
        .send({ error: "Nur Regeln mit mindestens 2 Modulen unterstützen Rotation." });
    }
    const updated = repo.advanceScheduleRuleRotation(existing.id)!;
    repo.invalidateDeviceRenderCache(updated.deviceId);
    await renderService.ensureDeviceRendered(updated.deviceId, true).catch(() => undefined);
    repo.addSystemLog({
      level: "info",
      category: "schedule",
      deviceId: updated.deviceId,
      message: `Schedule rotation manually advanced: ${updated.name} (step ${updated.rotationStep})`,
      details: { ruleId: updated.id, rotationStep: updated.rotationStep },
    });
    return updated;
  });

  app.delete<{ Params: { id: string } }>("/api/schedules/:id", async (req, reply) => {
    const existing = repo.getScheduleRule(req.params.id);
    if (!existing) return reply.code(404).send({ error: "Regel nicht gefunden" });
    repo.deleteScheduleRule(existing.id);
    await refreshDeviceAfterScheduleChange(existing.deviceId);
    repo.addSystemLog({
      level: "info",
      category: "schedule",
      deviceId: existing.deviceId,
      message: `Schedule rule deleted: ${existing.name}`,
      details: { ruleId: existing.id },
    });
    return { deleted: true };
  });
}
