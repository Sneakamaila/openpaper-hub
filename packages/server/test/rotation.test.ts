import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import type { DeviceDto, ScheduleRuleDto } from "@openpaper/shared";
import { buildOpenPaperApp, type OpenPaperAppContext } from "../src/app.js";
import { openDatabase } from "../src/db/index.js";
import {
  calculateNextWakeup,
  getLocalClockParts,
  resolveRuleModuleAtStep,
  simulate24HourTimeline,
  type ScheduleDeviceInput,
} from "../src/scheduler/sleepCalculator.js";

const TZ = "Europe/Berlin";
const cleanupQueue: Array<{ ctx?: OpenPaperAppContext; dirs: string[] }> = [];

afterEach(async () => {
  for (const item of cleanupQueue.splice(0)) {
    if (item.ctx) {
      await item.ctx.close();
    }
    for (const d of item.dirs) {
      fs.rmSync(d, { recursive: true, force: true });
    }
  }
});

function makeDeviceInput(overrides: Partial<ScheduleDeviceInput> = {}): ScheduleDeviceInput {
  return {
    ecoModeEnabled: false,
    ecoVoltageMv: 4550,
    ecoMultiplier: 2,
    lastVoltageMv: 5050,
    quietHoursEnabled: false,
    quietStart: "22:30",
    quietEnd: "06:45",
    defaultIntervalSec: 3600,
    pinnedModuleInstanceId: null,
    pinnedUntil: null,
    ...overrides,
  };
}

function makeRotationRule(overrides: Partial<ScheduleRuleDto> = {}): ScheduleRuleDto {
  return {
    id: "rot-1",
    deviceId: "d1",
    name: "Tages-Rotation",
    moduleInstanceId: "m1",
    moduleInstanceIds: ["m1", "m2", "m3"],
    modules: [
      { id: "m1", name: "Wetter", pluginId: "weather" },
      { id: "m2", name: "Zeitung", pluginId: "newspaper" },
      { id: "m3", name: "Kalender", pluginId: "calendar" },
    ],
    moduleName: "Wetter",
    pluginId: "weather",
    rotationMode: "sequential",
    rotationStep: 0,
    rotationLastServedAt: null,
    priority: 20,
    enabled: true,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    startTime: "00:00",
    endTime: "24:00",
    intervalSeconds: 3600,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("v0.2.2 multi-module rotation & schedule editing", () => {
  it("resolves sequential and anti-repeat deterministic shuffle rotations cleanly", () => {
    const seqRule = makeRotationRule();
    expect(resolveRuleModuleAtStep(seqRule, 0).moduleInstanceId).toBe("m1");
    expect(resolveRuleModuleAtStep(seqRule, 1).moduleInstanceId).toBe("m2");
    expect(resolveRuleModuleAtStep(seqRule, 2).moduleInstanceId).toBe("m3");
    expect(resolveRuleModuleAtStep(seqRule, 3).moduleInstanceId).toBe("m1");
    expect(resolveRuleModuleAtStep(seqRule, 2).nextModuleInstanceId).toBe("m1");

    // 3-item shuffle: every cycle hits all 3 items once, never repeats across cycle boundary
    const shuf3 = makeRotationRule({ rotationMode: "shuffle" });
    let prev: string | null = null;
    for (let cycle = 0; cycle < 15; cycle++) {
      const seen = new Set<string>();
      for (let off = 0; off < 3; off++) {
        const res = resolveRuleModuleAtStep(shuf3, cycle * 3 + off);
        expect(res.moduleInstanceId).not.toBe(prev);
        seen.add(res.moduleInstanceId);
        prev = res.moduleInstanceId;
      }
      expect(seen.size).toBe(3);
    }

    // 2-item shuffle: alternates cleanly with zero back-to-back repeats
    const shuf2 = makeRotationRule({
      id: "rot-2",
      moduleInstanceIds: ["m1", "m2"],
      modules: [
        { id: "m1", name: "A", pluginId: "weather" },
        { id: "m2", name: "B", pluginId: "calendar" },
      ],
      rotationMode: "shuffle",
    });
    let prev2: string | null = null;
    for (let step = 0; step < 12; step++) {
      const res = resolveRuleModuleAtStep(shuf2, step);
      expect(res.moduleInstanceId).not.toBe(prev2);
      prev2 = res.moduleInstanceId;
    }
  });

  it("does not clamp sleep to 60s when rotation is at step > 0 and simulates alternating timeline segments", () => {
    const dev = makeDeviceInput({ quietHoursEnabled: true, quietStart: "22:00", quietEnd: "07:00" });
    const rule = makeRotationRule({ rotationStep: 1, intervalSeconds: 3600 });

    const plan = calculateNextWakeup(dev, [rule], new Date("2026-12-16T11:00:00.000Z"), TZ);
    expect(plan.selection.moduleInstanceId).toBe("m2");
    expect(plan.selection.rotation?.currentIndex).toBe(1);
    expect(plan.selection.rotation?.nextModuleInstanceId).toBe("m3");
    // Must stay 3600s, NOT clamped to 60s because m2 !== moduleInstanceIds[0]
    expect(plan.sleepSeconds).toBe(3600);

    const timeline = simulate24HourTimeline(
      dev,
      [makeRotationRule({ rotationStep: 0, intervalSeconds: 3600 })],
      new Date("2026-12-16T12:00:00.000Z"),
      TZ
    );
    // 07:00..22:00 = 15 hourly wakeups cycling m1 -> m2 -> m3
    expect(timeline.dailyWakeups).toBe(15);
    expect(timeline.wakeups[0]!.moduleInstanceId).toBe("m1");
    expect(timeline.wakeups[0]!.moduleName).toBe("Wetter");
    expect(timeline.wakeups[1]!.moduleInstanceId).toBe("m2");
    expect(timeline.wakeups[2]!.moduleInstanceId).toBe("m3");
    expect(timeline.wakeups[3]!.moduleInstanceId).toBe("m1");

    const ruleSegments = timeline.segments.filter((s) => s.type === "rule");
    expect(ruleSegments.length).toBe(15);
    expect(ruleSegments[0]!.label).toBe("Wetter");
    expect(ruleSegments[1]!.label).toBe("Zeitung");
    expect(ruleSegments[2]!.label).toBe("Kalender");
    const firstWakeLocal = getLocalClockParts(new Date(timeline.wakeups[0]!.timestamp), TZ);
    expect(firstWakeLocal.hour).toBe(7);
  });

  it("migrates legacy schedule_rules rows idempotently and backfills module_instance_ids_json", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-rot-mig-"));
    cleanupQueue.push({ dirs: [tmpDir] });
    const dbPath = path.join(tmpDir, "data.db");

    const legacy = new Database(dbPath);
    legacy.exec(`
      CREATE TABLE devices (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        model TEXT NOT NULL DEFAULT 'epd13',
        frame_color TEXT NOT NULL DEFAULT 'natural-ash',
        orientation_mode TEXT NOT NULL DEFAULT 'portrait',
        landscape_rotation INTEGER NOT NULL DEFAULT 90,
        battery_chemistry TEXT NOT NULL DEFAULT 'nimh',
        eco_mode_enabled INTEGER NOT NULL DEFAULT 1,
        eco_voltage_mv INTEGER NOT NULL DEFAULT 4550,
        eco_multiplier REAL NOT NULL DEFAULT 2.0,
        quiet_hours_enabled INTEGER NOT NULL DEFAULT 1,
        quiet_start TEXT NOT NULL DEFAULT '22:30',
        quiet_end TEXT NOT NULL DEFAULT '06:45',
        default_interval_sec INTEGER NOT NULL DEFAULT 3600,
        motion_wakeup INTEGER NOT NULL DEFAULT 0,
        auto_rotation INTEGER NOT NULL DEFAULT 1,
        http_auth_user TEXT NOT NULL DEFAULT '',
        http_auth_password_enc TEXT NOT NULL DEFAULT '',
        pinned_module_instance_id TEXT,
        pinned_until TEXT,
        last_seen_at TEXT,
        last_wakeup_reason TEXT,
        last_voltage_mv INTEGER,
        last_rssi INTEGER,
        last_firmware_version TEXT,
        last_orientation INTEGER,
        last_usb_connected INTEGER,
        last_charging INTEGER,
        last_sleep_seconds INTEGER,
        next_expected_wake_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE module_instances (
        id TEXT PRIMARY KEY,
        plugin_id TEXT NOT NULL,
        name TEXT NOT NULL,
        config_json TEXT NOT NULL DEFAULT '{}',
        dither_settings_json TEXT NOT NULL DEFAULT '{}',
        enabled INTEGER NOT NULL DEFAULT 1,
        state_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE schedule_rules (
        id TEXT PRIMARY KEY,
        device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        module_instance_id TEXT NOT NULL REFERENCES module_instances(id) ON DELETE CASCADE,
        priority INTEGER NOT NULL DEFAULT 10,
        enabled INTEGER NOT NULL DEFAULT 1,
        days_of_week_json TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
        start_time TEXT NOT NULL DEFAULT '00:00',
        end_time TEXT NOT NULL DEFAULT '24:00',
        interval_seconds INTEGER NOT NULL DEFAULT 3600,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO devices (id, slug, name, created_at, updated_at)
      VALUES ('d-old', '1', 'OpenPaper L', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z');
      INSERT INTO module_instances (id, plugin_id, name, created_at, updated_at)
      VALUES ('m-old', 'testcard', 'Willkommenskarte', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z');
      INSERT INTO schedule_rules (id, device_id, name, module_instance_id, created_at, updated_at)
      VALUES ('r-old', 'd-old', 'Standard', 'm-old', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z');
    `);
    legacy.close();

    const upgraded = openDatabase(dbPath, false);
    const cols = upgraded.prepare("PRAGMA table_info(schedule_rules)").all() as Array<{ name: string }>;
    const names = new Set(cols.map((c) => c.name));
    expect(names.has("module_instance_ids_json")).toBe(true);
    expect(names.has("rotation_mode")).toBe(true);
    expect(names.has("rotation_step")).toBe(true);
    expect(names.has("rotation_last_served_at")).toBe(true);

    const row = upgraded
      .prepare("SELECT module_instance_ids_json, rotation_mode, rotation_step FROM schedule_rules WHERE id = 'r-old'")
      .get() as { module_instance_ids_json: string; rotation_mode: string; rotation_step: number };
    expect(JSON.parse(row.module_instance_ids_json)).toEqual(["m-old"]);
    expect(row.rotation_mode).toBe("sequential");
    expect(row.rotation_step).toBe(0);
    upgraded.close();
  });

  it("executes full rotation lifecycle across gateway, PreRenderWorker, skip APIs, and safe module deletion", async () => {
    const tmpCfg = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-rot-cfg-"));
    const tmpMedia = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-rot-med-"));
    const entry: { ctx?: OpenPaperAppContext; dirs: string[] } = { dirs: [tmpCfg, tmpMedia] };
    cleanupQueue.push(entry);

    // Create 3 visually distinct local slide images in subfolders a/, b/, c/
    const colors = [
      { dir: "a", rgb: { r: 220, g: 30, b: 30 } },
      { dir: "b", rgb: { r: 30, g: 180, b: 40 } },
      { dir: "c", rgb: { r: 30, g: 80, b: 220 } },
    ];
    for (const c of colors) {
      const sub = path.join(tmpMedia, c.dir);
      fs.mkdirSync(sub, { recursive: true });
      await sharp({
        create: { width: 600, height: 800, channels: 3, background: c.rgb },
      })
        .jpeg()
        .toFile(path.join(sub, "img.jpg"));
    }

    const ctx = await buildOpenPaperApp({
      configDir: tmpCfg,
      mediaDir: tmpMedia,
      startWorker: false,
    });
    entry.ctx = ctx;

    const device = ctx.repo.listDeviceRows()[0]!;
    // Disable quiet hours so test timing works cleanly at any hour UTC or CET
    await ctx.app.inject({
      method: "PATCH",
      url: `/api/devices/${device.id}`,
      payload: { quietHoursEnabled: false },
    });

    const createMod = async (modName: string, subfolder: string) => {
      const res = await ctx.app.inject({
        method: "POST",
        url: "/api/modules",
        payload: {
          pluginId: "slideshow",
          name: modName,
          config: { source: "local", localSubfolder: subfolder, showCaption: false },
        },
      });
      expect(res.statusCode).toBe(201);
      return (res.json() as { id: string }).id;
    };

    const m1 = await createMod("Rot Red", "a");
    const m2 = await createMod("Rot Green", "b");
    const m3 = await createMod("Rot Blue", "c");

    // Remove seeded default rule and create high-priority 3-module sequential rotation
    for (const r of ctx.repo.listScheduleRulesForDevice(device.id)) {
      await ctx.app.inject({ method: "DELETE", url: `/api/schedules/${r.id}` });
    }

    const rotRes = await ctx.app.inject({
      method: "POST",
      url: "/api/schedules",
      payload: {
        deviceId: device.id,
        name: "Stündliche Galerie",
        moduleInstanceIds: [m1, m2, m3],
        rotationMode: "sequential",
        priority: 30,
        intervalSeconds: 3600,
      },
    });
    expect(rotRes.statusCode).toBe(201);
    const rule = rotRes.json() as ScheduleRuleDto;
    expect(rule.moduleInstanceIds).toEqual([m1, m2, m3]);
    expect(rule.modules?.map((m) => m.name)).toEqual(["Rot Red", "Rot Green", "Rot Blue"]);

    // Wait briefly for initial render, then check DeviceDto shows m1 (no skip!) and next = m2
    await ctx.renderService.ensureDeviceRendered(device.id, true);
    const dto0Res = await ctx.app.inject({ method: "GET", url: `/api/devices/${device.id}` });
    const dto0 = dto0Res.json() as DeviceDto;
    expect(dto0.activeModuleInstanceId).toBe(m1);
    expect(dto0.activeRotation?.currentIndex).toBe(0);
    expect(dto0.activeRotation?.nextModuleInstanceId).toBe(m2);

    // 1) First real device wakeup -> serves m1 (NO skip) & records rotationLastServedAt
    const gw1 = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
      headers: { "x-openpaper-wakeup": "timer", "x-openpaper-battery-millivolts": "5100" },
    });
    expect(gw1.statusCode).toBe(200);
    const etag1 = gw1.headers["etag"] as string;
    const ruleAfter1 = ctx.repo.getScheduleRule(rule.id)!;
    expect(ruleAfter1.rotationStep).toBe(0);
    expect(ruleAfter1.rotationLastServedAt).not.toBeNull();

    // 2) Rapid HTTP retry (<30s) -> debounced, serves m1 again (step remains 0)
    const gwRetry = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
      headers: { "if-none-match": etag1, "x-openpaper-wakeup": "timer" },
    });
    expect(gwRetry.statusCode).toBe(304);
    expect(ctx.repo.getScheduleRule(rule.id)!.rotationStep).toBe(0);

    // 3) Simulated wakeup never mutates rotationState
    const simRes = await ctx.app.inject({
      method: "POST",
      url: `/api/devices/${device.id}/simulate-wakeup`,
      payload: {},
    });
    expect(simRes.statusCode).toBe(200);
    expect(ctx.repo.getScheduleRule(rule.id)!.rotationStep).toBe(0);

    // 4) PreRenderWorker enters predictive lead window -> auto-advances step 0 -> 1 & pre-renders m2!
    const twoMinAhead = new Date(Date.now() + 120_000).toISOString();
    ctx.db
      .prepare("UPDATE devices SET next_expected_wake_at = ? WHERE id = ?")
      .run(twoMinAhead, device.id);

    await ctx.worker.tick();

    const ruleAfterWorker = ctx.repo.getScheduleRule(rule.id)!;
    expect(ruleAfterWorker.rotationStep).toBe(1);
    expect(ruleAfterWorker.rotationLastServedAt).toBeNull();
    expect(ctx.repo.getRenderCache(device.id)?.module_instance_id).toBe(m2);

    // Next tick in same lead window does NOT double-advance!
    await ctx.worker.tick();
    expect(ctx.repo.getScheduleRule(rule.id)!.rotationStep).toBe(1);

    // 5) Real wakeup now gets pre-rendered m2 instantaneously with HTTP 200 & different ETag!
    const gw2 = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
      headers: { "if-none-match": etag1, "x-openpaper-wakeup": "timer" },
    });
    expect(gw2.statusCode).toBe(200);
    expect(gw2.headers["etag"]).not.toBe(etag1);
    expect(ctx.repo.getScheduleRule(rule.id)!.rotationStep).toBe(1);
    expect(ctx.repo.getScheduleRule(rule.id)!.rotationLastServedAt).not.toBeNull();

    // 6) Early wakeup >= 30s after last serve (button press) -> gateway fallback advances step 1 -> 2 (m3)!
    const twoMinAgo = new Date(Date.now() - 120_000).toISOString();
    ctx.db
      .prepare("UPDATE schedule_rules SET rotation_last_served_at = ? WHERE id = ?")
      .run(twoMinAgo, rule.id);

    const gw3 = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
      headers: { "x-openpaper-wakeup": "button" },
    });
    expect(gw3.statusCode).toBe(200);
    expect(ctx.repo.getScheduleRule(rule.id)!.rotationStep).toBe(2);
    expect(ctx.repo.getRenderCache(device.id)?.module_instance_id).toBe(m3);

    // 7) Manual skip endpoints
    const devNext = await ctx.app.inject({
      method: "POST",
      url: `/api/devices/${device.id}/rotate-next`,
    });
    expect(devNext.statusCode).toBe(200);
    expect((devNext.json() as DeviceDto).activeModuleInstanceId).toBe(m1); // wrapped 2 -> 3 % 3 = 0

    const schedNext = await ctx.app.inject({
      method: "POST",
      url: `/api/schedules/${rule.id}/advance`,
    });
    expect(schedNext.statusCode).toBe(200);
    expect((schedNext.json() as ScheduleRuleDto).rotationStep).toBe(4);
    expect(ctx.repo.getRenderCache(device.id)?.module_instance_id).toBe(m2);

    // 8) Editing rule metadata preserves rotationStep; changing playlist resets step to 0
    const patchMeta = await ctx.app.inject({
      method: "PATCH",
      url: `/api/schedules/${rule.id}`,
      payload: { name: "Meine Rotation", priority: 40 },
    });
    expect(patchMeta.statusCode).toBe(200);
    expect((patchMeta.json() as ScheduleRuleDto).rotationStep).toBe(4);

    // 9) Deleting the 1st module (m1) preserves the rotation rule cleanly with [m2, m3]
    const delModRes = await ctx.app.inject({
      method: "DELETE",
      url: `/api/modules/${m1}`,
    });
    expect(delModRes.statusCode).toBe(200);

    const survivedRule = ctx.repo.getScheduleRule(rule.id);
    expect(survivedRule).not.toBeNull();
    expect(survivedRule!.moduleInstanceId).toBe(m2);
    expect(survivedRule!.moduleInstanceIds).toEqual([m2, m3]);
    expect(survivedRule!.rotationStep).toBe(0);
  }, 60_000);
});
