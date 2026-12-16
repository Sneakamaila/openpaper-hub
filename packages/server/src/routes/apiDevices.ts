import fs from "node:fs";
import type { FastifyInstance } from "fastify";
import {
  DeviceCreateSchema,
  DeviceUpdateSchema,
  type SimulateWakeupInput,
} from "@openpaper/shared";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import type { HubRepository } from "../db/repositories.js";
import {
  rowToScheduleInput,
  type RenderService,
} from "../scheduler/renderService.js";
import { simulate24HourTimeline } from "../scheduler/sleepCalculator.js";
import { runSimulatedWakeup } from "./deviceGateway.js";

const PinBodySchema = z.object({
  moduleInstanceId: z.string().nullable(),
  durationMinutes: z.number().int().min(1).max(43200).optional(),
});

const SimulateBodySchema = z.object({
  voltageMv: z.number().int().min(3000).max(6500).optional(),
  wakeupReason: z.enum(["timer", "button", "motion", "reset"]).optional(),
  rssi: z.number().int().min(-120).max(0).optional(),
  orientation: z.number().int().min(0).max(3).optional(),
  firmwareVersion: z.string().max(32).optional(),
  ifNoneMatch: z.string().max(128).optional(),
});

export function registerDeviceApiRoutes(
  app: FastifyInstance,
  cfg: AppConfig,
  repo: HubRepository,
  renderService: RenderService
): void {
  app.get("/api/devices", async () => {
    const rows = repo.listDeviceRows();
    return rows.map((row) => renderService.buildEnrichedDeviceDto(row));
  });

  app.get<{ Params: { id: string } }>("/api/devices/:id", async (req, reply) => {
    const row = repo.getDeviceRowById(req.params.id);
    if (!row) return reply.code(404).send({ error: "Gerät nicht gefunden" });
    return renderService.buildEnrichedDeviceDto(row);
  });

  app.post("/api/devices", async (req, reply) => {
    const parsed = DeviceCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const existingSlug = repo.getDeviceRowBySlug(parsed.data.slug.toLowerCase());
    if (existingSlug) {
      return reply.code(409).send({ error: `Slug '${parsed.data.slug}' existiert bereits.` });
    }
    const created = repo.createDevice(parsed.data);
    repo.addSystemLog({
      level: "info",
      category: "device",
      deviceId: created.id,
      message: `Device created: ${created.name} (/${created.slug}, ${created.model}, ${created.frame_color})`,
    });
    await renderService.ensureDeviceRendered(created.id, true).catch(() => undefined);
    return reply.code(201).send(renderService.buildEnrichedDeviceDto(created));
  });

  app.patch<{ Params: { id: string } }>("/api/devices/:id", async (req, reply) => {
    const parsed = DeviceUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    if (parsed.data.slug) {
      const conflict = repo.getDeviceRowBySlug(parsed.data.slug.toLowerCase());
      if (conflict && conflict.id !== req.params.id) {
        return reply.code(409).send({ error: `Slug '${parsed.data.slug}' wird bereits genutzt.` });
      }
    }
    const updated = repo.updateDevice(req.params.id, parsed.data);
    if (!updated) return reply.code(404).send({ error: "Gerät nicht gefunden" });

    repo.addSystemLog({
      level: "info",
      category: "device",
      deviceId: updated.id,
      message: `Device updated: ${updated.name} (/${updated.slug}, ${updated.model}, ${updated.frame_color}, ${updated.orientation_mode})`,
    });
    repo.invalidateDeviceRenderCache(updated.id);
    await renderService.ensureDeviceRendered(updated.id, true).catch(() => undefined);
    return renderService.buildEnrichedDeviceDto(updated);
  });

  app.delete<{ Params: { id: string } }>("/api/devices/:id", async (req, reply) => {
    const existing = repo.getDeviceRowById(req.params.id);
    const ok = repo.deleteDevice(req.params.id);
    if (!ok) return reply.code(404).send({ error: "Gerät nicht gefunden" });
    repo.addSystemLog({
      level: "info",
      category: "device",
      message: `Device deleted: ${existing?.name ?? req.params.id} (/${existing?.slug ?? "?"})`,
    });
    return { deleted: true };
  });

  app.get<{ Params: { id: string } }>("/api/devices/:id/telemetry", async (req, reply) => {
    const row = repo.getDeviceRowById(req.params.id);
    if (!row) return reply.code(404).send({ error: "Gerät nicht gefunden" });
    return repo.listTelemetry(row.id, 200);
  });

  app.get<{ Params: { id: string } }>("/api/devices/:id/timeline", async (req, reply) => {
    const row = repo.getDeviceRowById(req.params.id);
    if (!row) return reply.code(404).send({ error: "Gerät nicht gefunden" });
    const rules = repo.listScheduleRulesForDevice(row.id);
    return simulate24HourTimeline(rowToScheduleInput(row), rules, new Date(), cfg.timezone);
  });

  app.post<{ Params: { id: string } }>("/api/devices/:id/render", async (req, reply) => {
    const row = repo.getDeviceRowById(req.params.id);
    if (!row) return reply.code(404).send({ error: "Gerät nicht gefunden" });
    await renderService.ensureDeviceRendered(row.id, true);
    const refreshed = repo.getDeviceRowById(row.id)!;
    return renderService.buildEnrichedDeviceDto(refreshed);
  });

  app.post<{ Params: { id: string } }>("/api/devices/:id/rotate-next", async (req, reply) => {
    const row = repo.getDeviceRowById(req.params.id);
    if (!row) return reply.code(404).send({ error: "Gerät nicht gefunden" });

    const plan = renderService.getActivePlanForDevice(row);
    if (plan.selection.isPinned) {
      return reply
        .code(400)
        .send({ error: "Schnell-Pin ist aktiv — bitte zuerst Pin lösen, um weiterzuschalten." });
    }
    if (!plan.selection.ruleId || !plan.selection.rotation) {
      return reply
        .code(400)
        .send({ error: "Aktuelle Regel enthält keine Modul-Rotation." });
    }

    const updatedRule = repo.advanceScheduleRuleRotation(plan.selection.ruleId);
    repo.invalidateDeviceRenderCache(row.id);
    await renderService.ensureDeviceRendered(row.id, true);

    repo.addSystemLog({
      level: "info",
      category: "device",
      deviceId: row.id,
      message: `Manually rotated /${row.slug} (${plan.selection.ruleName}) -> ${plan.selection.rotation.nextModuleName}`,
      details: {
        ruleId: plan.selection.ruleId,
        rotationStep: updatedRule?.rotationStep,
        nextModuleInstanceId: plan.selection.rotation.nextModuleInstanceId,
      },
    });

    const refreshed = repo.getDeviceRowById(row.id)!;
    return renderService.buildEnrichedDeviceDto(refreshed);
  });

  app.post<{ Params: { id: string } }>("/api/devices/:id/pin", async (req, reply) => {
    const parsed = PinBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    if (parsed.data.moduleInstanceId) {
      const mod = repo.getModuleInstanceRow(parsed.data.moduleInstanceId);
      if (!mod) return reply.code(404).send({ error: "Modul-Instanz nicht gefunden" });
    }
    const updated = repo.setDevicePin(
      req.params.id,
      parsed.data.moduleInstanceId,
      parsed.data.durationMinutes
    );
    if (!updated) return reply.code(404).send({ error: "Gerät nicht gefunden" });
    repo.addSystemLog({
      level: "info",
      category: "device",
      deviceId: updated.id,
      message: parsed.data.moduleInstanceId
        ? `Pinned module ${parsed.data.moduleInstanceId} on /${updated.slug}`
        : `Unpinned module override on /${updated.slug}`,
    });
    repo.invalidateDeviceRenderCache(updated.id);
    await renderService.ensureDeviceRendered(updated.id, true).catch(() => undefined);
    return renderService.buildEnrichedDeviceDto(updated);
  });

  app.post<{ Params: { id: string } }>(
    "/api/devices/:id/simulate-wakeup",
    async (req, reply) => {
      const row = repo.getDeviceRowById(req.params.id);
      if (!row) return reply.code(404).send({ error: "Gerät nicht gefunden" });
      const parsed = SimulateBodySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({ error: parsed.error.flatten() });
      }
      const input: SimulateWakeupInput = parsed.data;
      return runSimulatedWakeup({
        device: row,
        input,
        cfg,
        repo,
        renderService,
      });
    }
  );

  app.get<{ Params: { id: string } }>("/api/devices/:id/preview/sim.png", async (req, reply) => {
    const row = repo.getDeviceRowById(req.params.id);
    if (!row) return reply.code(404).send({ error: "Gerät nicht gefunden" });
    const cache = await renderService.ensureDeviceRendered(row.id, false);
    if (!cache || !fs.existsSync(cache.preview_sim_path)) {
      return reply.code(404).send({ error: "Vorschau nicht verfügbar" });
    }
    return reply
      .type("image/png")
      .header("Cache-Control", "no-store")
      .send(fs.readFileSync(cache.preview_sim_path));
  });

  app.get<{ Params: { id: string } }>("/api/devices/:id/preview/orig.png", async (req, reply) => {
    const row = repo.getDeviceRowById(req.params.id);
    if (!row) return reply.code(404).send({ error: "Gerät nicht gefunden" });
    const cache = await renderService.ensureDeviceRendered(row.id, false);
    if (!cache || !fs.existsSync(cache.preview_orig_path)) {
      return reply.code(404).send({ error: "Vorschau nicht verfügbar" });
    }
    return reply
      .type("image/png")
      .header("Cache-Control", "no-store")
      .send(fs.readFileSync(cache.preview_orig_path));
  });

  app.get<{ Params: { id: string } }>("/api/devices/:id/preview/image.bmp", async (req, reply) => {
    const row = repo.getDeviceRowById(req.params.id);
    if (!row) return reply.code(404).send({ error: "Gerät nicht gefunden" });
    const cache = await renderService.ensureDeviceRendered(row.id, false);
    if (!cache || !fs.existsSync(cache.bmp_path)) {
      return reply.code(404).send({ error: "BMP nicht verfügbar" });
    }
    return reply
      .type("image/bmp")
      .header("Content-Disposition", `attachment; filename="${row.slug}.bmp"`)
      .header("Cache-Control", "no-store")
      .send(fs.readFileSync(cache.bmp_path));
  });
}
