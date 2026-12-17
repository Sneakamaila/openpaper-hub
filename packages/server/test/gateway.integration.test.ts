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

  it("clears pin & cache on module deletion and serves valid 4-bit standby BMP when 0 modules exist", async () => {
    const tmpCfg = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-empty-"));
    const entry: { ctx?: OpenPaperAppContext; dirs: string[] } = { dirs: [tmpCfg] };
    cleanupQueue.push(entry);

    const ctx = await buildOpenPaperApp({
      configDir: tmpCfg,
      mediaDir: tmpCfg,
      startWorker: false,
    });
    entry.ctx = ctx;

    const device = ctx.repo.listDeviceRows()[0]!;
    const seededMods = ctx.repo.listModuleInstanceRows();
    expect(seededMods.length).toBeGreaterThanOrEqual(1);

    // Pin seeded module first, then delete all modules
    await ctx.app.inject({
      method: "PATCH",
      url: `/api/devices/${device.id}`,
      payload: { pinnedModuleInstanceId: seededMods[0]!.id },
    });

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
      renderCache: unknown;
      pinnedModuleInstanceId: string | null;
      activeModuleInstanceId: string | null;
    }>;
    expect(devicesAfter[0]!.renderCache).toBeNull();
    expect(devicesAfter[0]!.pinnedModuleInstanceId).toBeNull();
    expect(devicesAfter[0]!.activeModuleInstanceId).toBeNull();

    const previewRes = await ctx.app.inject({
      method: "GET",
      url: `/api/devices/${device.id}/preview/sim.png`,
    });
    expect(previewRes.statusCode).toBe(404);

    // Real firmware gateway request must succeed with cached 4-bit standby BMP + ETag + 304 support
    const gw1 = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
    });
    expect(gw1.statusCode).toBe(200);
    expect(gw1.headers["etag"]).toBeTruthy();
    expect(Number(gw1.headers["x-openpaper-sleep-seconds"])).toBeGreaterThanOrEqual(60);
    const header = parse4BitBmpHeader(gw1.rawPayload);
    expect(header.width).toBe(1200);
    expect(header.height).toBe(1600);
    expect(gw1.rawPayload.length).toBe(960118);

    const gw2 = await ctx.app.inject({
      method: "GET",
      url: `/d/${device.slug}/i.bmp`,
      headers: { "if-none-match": gw1.headers["etag"] as string },
    });
    expect(gw2.statusCode).toBe(304);
  }, 60_000);
});
