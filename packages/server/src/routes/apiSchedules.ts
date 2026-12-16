import type { FastifyInstance } from "fastify";
import { ScheduleRuleCreateSchema, ScheduleRuleUpdateSchema } from "@openpaper/shared";
import type { HubRepository } from "../db/repositories.js";

export function registerScheduleApiRoutes(app: FastifyInstance, repo: HubRepository): void {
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
    const mod = repo.getModuleInstanceRow(parsed.data.moduleInstanceId);
    if (!mod) return reply.code(404).send({ error: "Modul nicht gefunden" });

    const created = repo.createScheduleRule(parsed.data);
    repo.invalidateDeviceRenderCache(dev.id);
    return reply.code(201).send(created);
  });

  app.patch<{ Params: { id: string } }>("/api/schedules/:id", async (req, reply) => {
    const parsed = ScheduleRuleUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    if (parsed.data.moduleInstanceId) {
      const mod = repo.getModuleInstanceRow(parsed.data.moduleInstanceId);
      if (!mod) return reply.code(404).send({ error: "Modul nicht gefunden" });
    }
    const updated = repo.updateScheduleRule(req.params.id, parsed.data);
    if (!updated) return reply.code(404).send({ error: "Regel nicht gefunden" });
    repo.invalidateDeviceRenderCache(updated.deviceId);
    return updated;
  });

  app.delete<{ Params: { id: string } }>("/api/schedules/:id", async (req, reply) => {
    const existing = repo.getScheduleRule(req.params.id);
    if (!existing) return reply.code(404).send({ error: "Regel nicht gefunden" });
    repo.deleteScheduleRule(existing.id);
    repo.invalidateDeviceRenderCache(existing.deviceId);
    return { deleted: true };
  });
}
