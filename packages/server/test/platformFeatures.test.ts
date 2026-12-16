import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import {
  getFrameColorsForModel,
  RECENT_CHANGELOG,
  resolveFrameColorForModel,
  type SystemInfoDto,
  type SystemLogsResponseDto,
} from "@openpaper/shared";
import { buildOpenPaperApp, type OpenPaperAppContext } from "../src/app.js";
import { openDatabase } from "../src/db/index.js";
import { HtmlRenderer } from "../src/imaging/htmlRenderer.js";
import { ANIMAL_CATALOG } from "../src/plugins/animal/catalog.js";
import { ANIMAL_CATALOG_EN } from "../src/plugins/animal/catalogEn.js";
import { getGermanHolidaysForYear } from "../src/plugins/calendar/holidays.js";
import { parseIcsTextToEvents } from "../src/plugins/calendar/icsLoader.js";
import { testcardPlugin } from "../src/plugins/testcard/index.js";
import { describeWmoCode } from "../src/plugins/weather/openMeteo.js";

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

describe("v0.2.1 platform features (frames, changelog, 7-day logs, bilingual i18n)", () => {
  it("supports paperlesspaper frame finishes, model normalization, and idempotent legacy migration", async () => {
    expect(getFrameColorsForModel("epd13").length).toBe(8);
    expect(getFrameColorsForModel("epd7").map((c) => c.id)).toEqual([
      "natural-ash",
      "matte-black-grain",
      "white",
    ]);
    expect(resolveFrameColorForModel("epd7", "mint-green")).toBe("natural-ash");
    expect(resolveFrameColorForModel("epd13", "wenge")).toBe("wenge");

    // Simulate legacy pre-v0.2.1 database without frame_color, app_settings, or system_logs
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-mig-"));
    cleanupQueue.push({ dirs: [tmpDir] });
    const dbPath = path.join(tmpDir, "data.db");

    const legacy = new Database(dbPath);
    legacy.exec(`
      CREATE TABLE devices (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        model TEXT NOT NULL DEFAULT 'epd13',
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
      INSERT INTO devices (id, slug, name, model, created_at, updated_at)
      VALUES ('legacy-1', '1', 'Altgeraet', 'epd13', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z');
    `);
    legacy.close();

    const upgraded = openDatabase(dbPath, false);
    const cols = upgraded.prepare("PRAGMA table_info(devices)").all() as Array<{ name: string }>;
    expect(cols.some((c) => c.name === "frame_color")).toBe(true);
    const row = upgraded.prepare("SELECT frame_color FROM devices WHERE id = 'legacy-1'").get() as {
      frame_color: string;
    };
    expect(row.frame_color).toBe("natural-ash");
    upgraded.close();

    // Verify API frame creation & automatic epd7 frameColor normalization on model change
    const tmpCfg = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-api-"));
    const entry: { ctx?: OpenPaperAppContext; dirs: string[] } = { dirs: [tmpCfg] };
    cleanupQueue.push(entry);

    const ctx = await buildOpenPaperApp({ configDir: tmpCfg, mediaDir: tmpCfg, startWorker: false });
    entry.ctx = ctx;

    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/api/devices",
      payload: {
        slug: "living",
        name: "Living Room",
        model: "epd13",
        frameColor: "mint-green",
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json() as { id: string; frameColor: string; model: string };
    expect(created.frameColor).toBe("mint-green");

    const patchRes = await ctx.app.inject({
      method: "PATCH",
      url: `/api/devices/${created.id}`,
      payload: { model: "epd7" },
    });
    expect(patchRes.statusCode).toBe(200);
    const patched = patchRes.json() as { model: string; frameColor: string };
    expect(patched.model).toBe("epd7");
    expect(patched.frameColor).toBe("natural-ash");
  });

  it("persists DE/EN system language, exposes 3-entry changelog, localizes manifests, and prunes logs after 7 days", async () => {
    const tmpCfg = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-sys-"));
    const entry: { ctx?: OpenPaperAppContext; dirs: string[] } = { dirs: [tmpCfg] };
    cleanupQueue.push(entry);

    const ctx = await buildOpenPaperApp({ configDir: tmpCfg, mediaDir: tmpCfg, startWorker: false });
    entry.ctx = ctx;

    const sysDeRes = await ctx.app.inject({ method: "GET", url: "/api/system/info" });
    expect(sysDeRes.statusCode).toBe(200);
    const sysDe = sysDeRes.json() as SystemInfoDto;
    expect(sysDe.language).toBe("de");
    expect(sysDe.changelog).toHaveLength(3);
    expect(sysDe.changelog[0]!.version).toBe(RECENT_CHANGELOG[0]!.version);
    expect(sysDe.plugins.find((p) => p.id === "weather")?.name).toContain("Wetter");

    // Seed an 8-day-old stale log and a 6-day-old recent warning + error
    const now = Date.now();
    ctx.repo.addSystemLog({
      level: "info",
      category: "system",
      message: "Ancient 8d entry",
      timestamp: new Date(now - 8 * 86_400_000).toISOString(),
    });
    ctx.repo.addSystemLog({
      level: "warn",
      category: "gateway",
      message: "Recent 6d low-battery warning",
      timestamp: new Date(now - 6 * 86_400_000).toISOString(),
    });
    ctx.repo.addSystemLog({
      level: "error",
      category: "render",
      message: "Sample render anomaly",
    });

    // Switch language to EN via API
    const putRes = await ctx.app.inject({
      method: "PUT",
      url: "/api/system/settings",
      payload: { language: "en" },
    });
    expect(putRes.statusCode).toBe(200);
    expect((putRes.json() as { language: string }).language).toBe("en");

    const sysEnRes = await ctx.app.inject({ method: "GET", url: "/api/system/info" });
    const sysEn = sysEnRes.json() as SystemInfoDto;
    expect(sysEn.language).toBe("en");
    expect(sysEn.plugins.find((p) => p.id === "weather")?.name).toBe("Weather (Open-Meteo)");
    expect(sysEn.plugins.find((p) => p.id === "slideshow")?.name).toBe("Photo Slideshow");

    // Query system logs with retention pruning + issues filter
    const logsRes = await ctx.app.inject({ method: "GET", url: "/api/system/logs?level=issues" });
    expect(logsRes.statusCode).toBe(200);
    const logsBody = logsRes.json() as SystemLogsResponseDto;
    expect(logsBody.retentionDays).toBe(7);
    expect(logsBody.counts.warn).toBeGreaterThanOrEqual(1);
    expect(logsBody.counts.error).toBe(1);
    expect(logsBody.entries.every((e) => e.level === "warn" || e.level === "error")).toBe(true);
    expect(logsBody.entries.some((e) => e.message.includes("Recent 6d"))).toBe(true);

    const allLogsRes = await ctx.app.inject({ method: "GET", url: "/api/system/logs?level=all" });
    const allLogs = allLogsRes.json() as SystemLogsResponseDto;
    expect(allLogs.entries.some((e) => e.message === "Ancient 8d entry")).toBe(false);
    expect(allLogs.entries.some((e) => e.message.includes("DE -> EN"))).toBe(true);
  });

  it("renders bilingual plugin outputs and provides complete EN coverage for all 60 animal entries", async () => {
    // 1. Weather WMO descriptions
    expect(describeWmoCode(0, "de").label).toBe("Klar & Sonnig");
    expect(describeWmoCode(0, "en").label).toBe("Clear & Sunny");

    // 2. Calendar holidays & ICS all-day label
    const holEn = getGermanHolidaysForYear(2026, "DE-ALL", "en");
    expect(holEn.find((h) => h.dateStr === "2026-01-01")?.name).toBe("New Year's Day");

    const sampleIcs = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:allday-1",
      "DTSTART;VALUE=DATE:20261224",
      "DTEND;VALUE=DATE:20261225",
      "SUMMARY:Holiday",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const eventsEn = parseIcsTextToEvents(
      sampleIcs,
      { name: "Personal", url: "https://example.com/cal.ics", color: "blue" },
      new Date("2026-12-01T00:00:00Z"),
      new Date("2026-12-31T23:59:59Z"),
      "Europe/Berlin",
      "en"
    );
    expect(eventsEn[0]?.startTimeLabel).toBe("All day");

    // 3. Testcard plugin respects ctx.language
    const rendered = await testcardPlugin.render({
      instanceId: "tc1",
      instanceName: "Testcard",
      config: testcardPlugin.defaultConfig,
      state: {},
      updateState: () => undefined,
      logicalWidth: 1200,
      logicalHeight: 1600,
      orientation: "portrait",
      device: null,
      mediaDir: os.tmpdir(),
      gphotosCacheDir: os.tmpdir(),
      pluginCacheDir: os.tmpdir(),
      timezone: "Europe/Berlin",
      language: "en",
      htmlRenderer: new HtmlRenderer(null),
    });
    expect(rendered.kind).toBe("html");
    if (rendered.kind === "html") {
      expect(rendered.html).toContain('<html lang="en">');
      expect(rendered.html).toContain("6 Native Spectra-6 Ink Colors");
      expect(rendered.html).toContain("PORTRAIT");
    }

    // 4. Animal EN translation map covers all 60 slugs
    for (const animal of ANIMAL_CATALOG) {
      const en = ANIMAL_CATALOG_EN[animal.slug];
      expect(en, `Missing English translation for ${animal.slug}`).toBeDefined();
      expect(en!.name.length).toBeGreaterThan(1);
      expect(en!.fallbackSummary.length).toBeGreaterThan(20);
    }
  });
});
