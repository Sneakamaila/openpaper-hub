import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import { buildOpenPaperApp, type OpenPaperAppContext } from "../src/app.js";
import { parse4BitBmpHeader } from "../src/imaging/bmpEncoder.js";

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

describe("Device Gateway & Management API integration", () => {
  it("serves 4-bit BMP on wakeup, respects If-None-Match 304 + Sleep header, records telemetry, and serves settings JSON", async () => {
    const tmpCfg = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-cfg-"));
    const tmpMedia = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-med-"));
    const entry: { ctx?: OpenPaperAppContext; dirs: string[] } = { dirs: [tmpCfg, tmpMedia] };
    cleanupQueue.push(entry);

    await sharp({
      create: { width: 600, height: 800, channels: 3, background: { r: 240, g: 120, b: 30 } },
    })
      .jpeg()
      .toFile(path.join(tmpMedia, "sample.jpg"));

    const ctx = await buildOpenPaperApp({
      configDir: tmpCfg,
      mediaDir: tmpMedia,
      publicBaseUrl: "http://192.168.1.100:8765",
      startWorker: false,
    });
    entry.ctx = ctx;

    // Create a slideshow module and point device 1 schedule to it
    const devices = ctx.repo.listDeviceRows();
    expect(devices.length).toBe(1);
    const device = devices[0]!;

    const modRes = await ctx.app.inject({
      method: "POST",
      url: "/api/modules",
      payload: {
        pluginId: "slideshow",
        name: "Test Galerie",
        config: { source: "local", fitMode: "cover" },
      },
    });
    expect(modRes.statusCode).toBe(201);
    const mod = modRes.json() as { id: string };

    const rules = ctx.repo.listScheduleRulesForDevice(device.id);
    await ctx.app.inject({
      method: "PATCH",
      url: `/api/schedules/${rules[0]!.id}`,
      payload: { moduleInstanceId: mod.id },
    });

    // 1) First device fetch -> 200 OK with 960,118 byte 4-bit BMP + Sleep header + ETag
    const first = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
      headers: {
        "x-openpaper-battery-millivolts": "4920",
        "x-openpaper-usb-connected": "0",
        "x-openpaper-charging": "0",
        "x-openpaper-firmware-version": "0.1.35",
        "x-openpaper-display": "epd13",
        "x-openpaper-wakeup": "button",
        "x-openpaper-wifi-rssi": "-64",
        "x-openpaper-orientation": "0",
      },
    });

    expect(first.statusCode).toBe(200);
    expect(first.headers["content-type"]).toBe("image/bmp");
    const etag = first.headers["etag"] as string;
    expect(etag).toBeTruthy();
    expect(etag.length).toBeLessThanOrEqual(32);

    const lastModified = first.headers["last-modified"] as string;
    expect(lastModified).toBeTruthy();
    expect(lastModified).toMatch(/^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/);
    expect(lastModified.length).toBeLessThanOrEqual(128);

    const sleepSec = Number(first.headers["x-openpaper-sleep-seconds"]);
    expect(sleepSec).toBeGreaterThanOrEqual(60);
    expect(sleepSec).toBeLessThanOrEqual(86400);

    const bmp = first.rawPayload;
    expect(bmp.length).toBe(960118);
    const parsedBmp = parse4BitBmpHeader(bmp);
    expect(parsedBmp.width).toBe(1200);
    expect(parsedBmp.rawHeight).toBe(-1600);

    // 2) Repeat fetch with If-None-Match -> 304 Not Modified WITH X-OpenPaper-Sleep-Seconds
    const second = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
      headers: {
        "if-none-match": etag,
        "x-openpaper-battery-millivolts": "4910",
        "x-openpaper-wakeup": "timer",
      },
    });
    expect(second.statusCode).toBe(304);
    expect(second.rawPayload.length).toBe(0);
    expect(second.headers["etag"]).toBe(etag);
    expect(second.headers["last-modified"]).toMatch(
      /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/
    );
    expect(Number(second.headers["x-openpaper-sleep-seconds"])).toBeGreaterThanOrEqual(60);

    // 3) Telemetry recorded in DB
    const devAfterRes = await ctx.app.inject({
      method: "GET",
      url: `/api/devices/${device.id}`,
    });
    const devAfter = devAfterRes.json() as {
      lastVoltageMv: number;
      lastRssi: number;
      lastFirmwareVersion: string;
      lastWakeupReason: string;
    };
    expect(devAfter.lastVoltageMv).toBe(4910);
    expect(devAfter.lastRssi).toBe(-64);
    expect(devAfter.lastFirmwareVersion).toBe("0.1.35");
    expect(devAfter.lastWakeupReason).toBe("timer");

    // 4) Remote Settings JSON endpoint + 304 support
    const settings1 = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/s.json`,
    });
    expect(settings1.statusCode).toBe(200);
    expect(settings1.rawPayload.length).toBeLessThan(4096);
    const settingsBody = settings1.json() as {
      downloadUrl: string;
      chargerMode: boolean;
      timeout: number;
    };
    expect(settingsBody.chargerMode).toBe(false);
    expect(settingsBody.downloadUrl).toBe("http://192.168.1.100:8765/d/1/i.bmp");
    expect(settingsBody.downloadUrl.length).toBeLessThanOrEqual(128);

    const settings2 = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/s.json`,
      headers: { "if-none-match": settings1.headers["etag"] as string },
    });
    expect(settings2.statusCode).toBe(304);

    // 5) Basic Auth enforcement when enabled
    await ctx.app.inject({
      method: "PATCH",
      url: `/api/devices/${device.id}`,
      payload: { httpAuthUser: "frame", httpAuthPassword: "secret" },
    });

    const unauth = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
    });
    expect(unauth.statusCode).toBe(401);

    const authHeader = "Basic " + Buffer.from("frame:secret").toString("base64");
    const authed = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
      headers: { authorization: authHeader },
    });
    expect(authed.statusCode).toBe(200);
  });

  it("renders testcard plugin with Chrome when Chrome binary is present", async () => {
    const tmpCfg = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-chrome-"));
    const entry: { ctx?: OpenPaperAppContext; dirs: string[] } = { dirs: [tmpCfg] };
    cleanupQueue.push(entry);

    const ctx = await buildOpenPaperApp({
      configDir: tmpCfg,
      mediaDir: tmpCfg,
      startWorker: false,
    });
    entry.ctx = ctx;

    if (!ctx.htmlRenderer.isAvailable()) {
      return;
    }

    const device = ctx.repo.listDeviceRows()[0]!;
    const cache = await ctx.renderService.ensureDeviceRendered(device.id, true);
    expect(cache).not.toBeNull();
    expect(fs.existsSync(cache!.bmp_path)).toBe(true);
    expect(fs.statSync(cache!.bmp_path).size).toBe(960118);
  }, 60_000);

  it("renders pre-cached 4-bit standby BMP & previews when 0 modules exist, without needing Chromium", async () => {
    const tmpCfg = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-empty-"));
    const entry: { ctx?: OpenPaperAppContext; dirs: string[] } = { dirs: [tmpCfg] };
    cleanupQueue.push(entry);

    const ctx = await buildOpenPaperApp({
      configDir: tmpCfg,
      mediaDir: tmpCfg,
      chromePath: null,
      startWorker: false,
    });
    entry.ctx = ctx;

    const device = ctx.repo.listDeviceRows()[0]!;
    const seededMods = ctx.repo.listModuleInstanceRows();
    expect(seededMods.length).toBeGreaterThanOrEqual(1);

    // Pin seeded module first, then delete all modules
    const pinRes = await ctx.app.inject({
      method: "POST",
      url: `/api/devices/${device.id}/pin`,
      payload: { moduleInstanceId: seededMods[0]!.id },
    });
    expect(pinRes.statusCode).toBe(200);

    for (const m of seededMods) {
      const delRes = await ctx.app.inject({
        method: "DELETE",
        url: `/api/modules/${m.id}`,
      });
      expect(delRes.statusCode).toBe(200);
    }

    const listRes = await ctx.app.inject({ method: "GET", url: "/api/devices" });
    const devicesAfter = listRes.json() as Array<{
      id: string;
      pinnedModuleInstanceId: string | null;
      activeModuleInstanceId: string | null;
      renderCache: {
        moduleInstanceId: string | null;
        meta: { standby?: boolean; standbyReason?: string };
      } | null;
    }>;
    expect(devicesAfter[0]!.pinnedModuleInstanceId).toBeNull();
    expect(devicesAfter[0]!.activeModuleInstanceId).toBeNull();
    expect(devicesAfter[0]!.renderCache).not.toBeNull();
    expect(devicesAfter[0]!.renderCache!.moduleInstanceId).toBeNull();
    expect(devicesAfter[0]!.renderCache!.meta.standby).toBe(true);
    expect(devicesAfter[0]!.renderCache!.meta.standbyReason).toBe("no-modules");

    const simRes = await ctx.app.inject({
      method: "GET",
      url: `/api/devices/${device.id}/preview/sim.png`,
    });
    expect(simRes.statusCode).toBe(200);
    expect(simRes.headers["content-type"]).toContain("image/png");

    const origRes = await ctx.app.inject({
      method: "GET",
      url: `/api/devices/${device.id}/preview/orig.png`,
    });
    expect(origRes.statusCode).toBe(200);
    expect(origRes.headers["content-type"]).toContain("image/png");

    const dlRes = await ctx.app.inject({
      method: "GET",
      url: `/api/devices/${device.id}/preview/image.bmp`,
    });
    expect(dlRes.statusCode).toBe(200);
    expect(dlRes.rawPayload.length).toBe(960118);

    // Real firmware gateway request must serve pre-rendered 4-bit standby BMP instantaneously (<1s) + 304 support
    const t0 = Date.now();
    const gw1 = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
    });
    expect(Date.now() - t0).toBeLessThan(1500);
    expect(gw1.statusCode).toBe(200);
    const etag = gw1.headers["etag"] as string;
    expect(etag).toBeTruthy();
    expect(etag.length).toBeLessThanOrEqual(32);
    expect(Number(gw1.headers["x-openpaper-sleep-seconds"])).toBeGreaterThanOrEqual(60);
    const header = parse4BitBmpHeader(gw1.rawPayload);
    expect(header.width).toBe(1200);
    expect(header.height).toBe(1600);
    expect(gw1.rawPayload.length).toBe(960118);

    const gw2 = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
      headers: { "if-none-match": etag },
    });
    expect(gw2.statusCode).toBe(304);
  });

  it("switches to Standby when schedules are paused or deleted, handles OpenPaper 7 & survives render errors", async () => {
    const tmpCfg = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-paused-"));
    const tmpMedia = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-paused-med-"));
    const entry: { ctx?: OpenPaperAppContext; dirs: string[] } = { dirs: [tmpCfg, tmpMedia] };
    cleanupQueue.push(entry);

    await sharp({
      create: { width: 600, height: 800, channels: 3, background: { r: 20, g: 130, b: 220 } },
    })
      .jpeg()
      .toFile(path.join(tmpMedia, "blue.jpg"));

    const ctx = await buildOpenPaperApp({
      configDir: tmpCfg,
      mediaDir: tmpMedia,
      chromePath: null,
      startWorker: false,
    });
    entry.ctx = ctx;

    const device = ctx.repo.listDeviceRows()[0]!;
    const modRes = await ctx.app.inject({
      method: "POST",
      url: "/api/modules",
      payload: {
        pluginId: "slideshow",
        name: "Galerie Aktiv",
        config: { source: "local", fitMode: "cover" },
      },
    });
    expect(modRes.statusCode).toBe(201);
    const mod = modRes.json() as { id: string };

    const rules = ctx.repo.listScheduleRulesForDevice(device.id);
    await ctx.app.inject({
      method: "PATCH",
      url: `/api/schedules/${rules[0]!.id}`,
      payload: { moduleInstanceId: mod.id },
    });

    const activeGw = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
    });
    expect(activeGw.statusCode).toBe(200);
    const activeEtag = activeGw.headers["etag"] as string;

    // Pause schedule rule -> frame must switch to Standby ("no-active-schedule"), NOT show the unscheduled module
    const pauseRes = await ctx.app.inject({
      method: "PATCH",
      url: `/api/schedules/${rules[0]!.id}`,
      payload: { enabled: false },
    });
    expect(pauseRes.statusCode).toBe(200);

    const devRes = await ctx.app.inject({ method: "GET", url: `/api/devices/${device.id}` });
    const devPaused = devRes.json() as {
      activeModuleInstanceId: string | null;
      renderCache: {
        moduleInstanceId: string | null;
        meta: { standby?: boolean; standbyReason?: string };
      } | null;
    };
    expect(devPaused.activeModuleInstanceId).toBeNull();
    expect(devPaused.renderCache?.meta.standby).toBe(true);
    expect(devPaused.renderCache?.meta.standbyReason).toBe("no-active-schedule");

    const standbyGw = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
      headers: { "if-none-match": activeEtag },
    });
    expect(standbyGw.statusCode).toBe(200);
    expect(standbyGw.headers["etag"]).not.toBe(activeEtag);
    expect(standbyGw.rawPayload.length).toBe(960118);

    // Repeat fetch with standby ETag -> 304
    const standby304 = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
      headers: { "if-none-match": standbyGw.headers["etag"] as string },
    });
    expect(standby304.statusCode).toBe(304);

    // Create OpenPaper 7 (epd7) in portrait & test Standby BMP dimensions (800x480 rotated = 192,118 bytes)
    const epd7Res = await ctx.app.inject({
      method: "POST",
      url: "/api/devices",
      payload: {
        slug: "mini7",
        name: "Flur Mini 7",
        model: "epd7",
        orientationMode: "portrait",
      },
    });
    expect(epd7Res.statusCode).toBe(201);
    const epd7Gw = await ctx.app.inject({ method: "GET", url: "/d/mini7/i.bmp" });
    expect(epd7Gw.statusCode).toBe(200);
    expect(epd7Gw.rawPayload.length).toBe(192118);
    const epd7Hdr = parse4BitBmpHeader(epd7Gw.rawPayload);
    expect(epd7Hdr.width).toBe(800);
    expect(epd7Hdr.height).toBe(480);

    // Deleting the paused rule keeps Standby cleanly
    const delRuleRes = await ctx.app.inject({
      method: "DELETE",
      url: `/api/schedules/${rules[0]!.id}`,
    });
    expect(delRuleRes.statusCode).toBe(200);

    // Simulate broken active module render on wakeup without Chromium -> gateway must NOT HTTP 500, falls back to Standby BMP
    const epd7Dev = epd7Res.json() as { id: string; slug: string };
    const seededCard = ctx.repo.listModuleInstanceRows().find((m) => m.plugin_id === "testcard")!;
    const epd7PinRes = await ctx.app.inject({
      method: "POST",
      url: `/api/devices/${epd7Dev.id}/pin`,
      payload: { moduleInstanceId: seededCard.id },
    });
    expect(epd7PinRes.statusCode).toBe(200);
    ctx.repo.invalidateDeviceRenderCache(epd7Dev.id);

    const brokenRenderGw = await ctx.app.inject({
      method: "GET",
      url: `/d/${epd7Dev.slug}/i.bmp`,
    });
    expect(brokenRenderGw.statusCode).toBe(200);
    expect(brokenRenderGw.rawPayload.length).toBe(192118);
  });

  it("recovers cleanly from firmware v0.1.41 cleared lastModified state after errors or battery swaps", async () => {
    const tmpCfg = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-fw41-"));
    const tmpMedia = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-fw41-med-"));
    const entry: { ctx?: OpenPaperAppContext; dirs: string[] } = { dirs: [tmpCfg, tmpMedia] };
    cleanupQueue.push(entry);

    await sharp({
      create: { width: 600, height: 800, channels: 3, background: { r: 210, g: 50, b: 40 } },
    })
      .jpeg()
      .toFile(path.join(tmpMedia, "red.jpg"));

    const ctx = await buildOpenPaperApp({
      configDir: tmpCfg,
      mediaDir: tmpMedia,
      chromePath: null,
      startWorker: false,
    });
    entry.ctx = ctx;

    const device = ctx.repo.listDeviceRows()[0]!;
    const modRes = await ctx.app.inject({
      method: "POST",
      url: "/api/modules",
      payload: {
        pluginId: "slideshow",
        name: "Galerie Recovery",
        config: { source: "local", fitMode: "cover" },
      },
    });
    expect(modRes.statusCode).toBe(201);
    const mod = modRes.json() as { id: string };

    const rules = ctx.repo.listScheduleRulesForDevice(device.id);
    await ctx.app.inject({
      method: "PATCH",
      url: `/api/schedules/${rules[0]!.id}`,
      payload: { moduleInstanceId: mod.id },
    });

    const assertFirmwareRecoveryHeaders = (res: {
      statusCode: number;
      headers: Record<string, unknown>;
    }) => {
      expect(res.statusCode).toBe(200);
      const etag = String(res.headers["etag"] ?? "").trim();
      const lastModified = String(res.headers["last-modified"] ?? "").trim();
      expect(etag.length).toBeGreaterThan(0);
      expect(lastModified.length).toBeGreaterThan(0);
      expect(lastModified).toMatch(
        /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/
      );
      expect(lastModified.length).toBeLessThanOrEqual(128);

      // Firmware main.cpp lines 2291-2297 check when settings.lastModified === "":
      // validator == settings.lastModified || lastMod == settings.lastModified
      // An empty Last-Modified causes "" == "" to evaluate true and deadlock forever.
      const validator = `etag:${etag}`;
      expect(validator.length).toBeLessThanOrEqual(128);
      expect(validator === "" || lastModified === "").toBe(false);
    };

    // 1) Active screen wakeup without If-None-Match (e.g. after error reset or battery swap)
    const activeRes = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
    });
    assertFirmwareRecoveryHeaders(activeRes);

    // 2) Simulated wakeup endpoint also includes Last-Modified in returned headers
    const simWakeRes = await ctx.app.inject({
      method: "POST",
      url: `/api/devices/${device.id}/simulate-wakeup`,
      payload: {},
    });
    expect(simWakeRes.statusCode).toBe(200);
    const simBody = simWakeRes.json() as {
      httpStatus: number;
      headers: Record<string, string>;
    };
    expect(simBody.httpStatus).toBe(200);
    expect(simBody.headers["Last-Modified"]).toBeTruthy();
    expect(simBody.headers["Last-Modified"]).toMatch(
      /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/
    );

    // 3) Standby screen wakeup without If-None-Match after deleting all modules
    for (const m of ctx.repo.listModuleInstanceRows()) {
      const delRes = await ctx.app.inject({
        method: "DELETE",
        url: `/api/modules/${m.id}`,
      });
      expect(delRes.statusCode).toBe(200);
    }

    const standbyRes = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
    });
    assertFirmwareRecoveryHeaders(standbyRes);
    expect(standbyRes.rawPayload.length).toBe(960118);
  });
});
