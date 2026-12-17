import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import {
  DKE_EPD13_PALETTE,
  DKE_EPD7_PALETTE,
  FRAME_COLOR_CATALOG,
  getSpectra6Palette,
  resolveDitherSettings,
} from "@openpaper/shared";
import { buildOpenPaperApp } from "../src/app.js";
import { HtmlRenderer } from "../src/imaging/htmlRenderer.js";
import { processImageToSpectra6 } from "../src/imaging/spectra6Pipeline.js";
import { openintegrationPlugin } from "../src/plugins/openintegration/index.js";

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("v0.6.0 epdoptimize 1.4 Spectra-6 Engine", () => {
  it("keeps pure white and black margins free of chroma speckling via convex-hull projection", async () => {
    // Soft gradient bar framed by solid white & black bands where classic error diffusion can leak noise
    const svg = `<svg width="240" height="160" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#1d3f89"/>
          <stop offset="50%" stop-color="#e84227"/>
          <stop offset="100%" stop-color="#f7dd48"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="240" height="40" fill="#ffffff"/>
      <rect x="0" y="40" width="240" height="80" fill="url(#g)"/>
      <rect x="0" y="120" width="240" height="40" fill="#000000"/>
    </svg>`;
    const input = await sharp(Buffer.from(svg)).png().toBuffer();

    const res = await processImageToSpectra6(input, {
      logicalWidth: 240,
      logicalHeight: 160,
      physicalRotation: 0,
      displayModel: "epd13",
      ditherSettings: resolveDitherSettings({
        preset: "auto",
        algorithm: "sierra3",
        gamutProjection: true,
        colorMatching: "lab",
        paletteMode: "measured-dke",
      }),
    });

    const { data, info } = await sharp(res.origPngBuffer)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    // Top white margin should stay pure white (255,255,255) across > 99% of pixels
    let pureWhite = 0;
    const totalTop = 30 * info.width;
    for (let y = 0; y < 30; y++) {
      for (let x = 0; x < info.width; x++) {
        const p = (y * info.width + x) * info.channels;
        if (data[p]! === 255 && data[p + 1]! === 255 && data[p + 2]! === 255) {
          pureWhite++;
        }
      }
    }
    expect(pureWhite / totalTop).toBeGreaterThan(0.99);

    // Bottom black margin should stay pure black (0,0,0) across > 99% of pixels
    let pureBlack = 0;
    const totalBottom = 30 * info.width;
    for (let y = 130; y < 160; y++) {
      for (let x = 0; x < info.width; x++) {
        const p = (y * info.width + x) * info.channels;
        if (data[p]! === 0 && data[p + 1]! === 0 && data[p + 2]! === 0) {
          pureBlack++;
        }
      }
    }
    expect(pureBlack / totalBottom).toBeGreaterThan(0.99);
  });

  it("supports distinct measured DKE palettes for OpenPaper L vs OpenPaper 7 and Blue Noise dithering", async () => {
    const p13 = getSpectra6Palette("measured-dke", "epd13");
    const p7 = getSpectra6Palette("measured-dke", "epd7");
    expect(p13[1]!.measuredRgb).toEqual(DKE_EPD13_PALETTE[1]!.measuredRgb);
    expect(p7[1]!.measuredRgb).toEqual(DKE_EPD7_PALETTE[1]!.measuredRgb);
    expect(p13[5]!.measuredRgb).not.toEqual(p7[5]!.measuredRgb);

    // Blue noise preset runs without errors and produces valid 4-bit BMP
    const photoSvg = `<svg width="160" height="120" xmlns="http://www.w3.org/2000/svg">
      <circle cx="80" cy="60" r="45" fill="#d97706"/>
      <rect x="0" y="95" width="160" height="25" fill="#1e3a8a"/>
    </svg>`;
    const input = await sharp(Buffer.from(photoSvg)).png().toBuffer();

    const blueRes = await processImageToSpectra6(input, {
      logicalWidth: 160,
      logicalHeight: 120,
      physicalRotation: 0,
      displayModel: "epd7",
      ditherSettings: resolveDitherSettings({
        algorithm: "blue-noise",
        paletteMode: "measured-dke",
        colorMatching: "chroma",
      }),
    });

    expect(blueRes.bmpBuffer.subarray(0, 2).toString("ascii")).toBe("BM");
    expect(blueRes.origPngBuffer.length).toBeGreaterThan(100);
    expect(FRAME_COLOR_CATALOG[0]!.label.de).toBe("Ahorn natur");
    expect(FRAME_COLOR_CATALOG[0]!.label.en).toBe("Natural Maple");
  });
});

describe("v0.6.0 Open Integration, Quick Send & Button Actions", () => {
  it("loads a local integration config.json and renders HTML via Chromium when available", async () => {
    const server = http.createServer((req, res) => {
      if (req.url === "/config.json") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            name: "Local Quote Card",
            version: "1.0.0",
            renderPage: "./render.html",
            nativeSettings: true,
          })
        );
        return;
      }
      if (req.url === "/render.html") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(`<!doctype html>
<html>
  <body style="margin:0;background:#ffffff;color:#000000;font-family:sans-serif;">
    <div id="quote">Waiting</div>
    <script>
      window.addEventListener("message", (ev) => {
        if (ev.data && ev.data.type === "INIT") {
          const msg = (ev.data.data && ev.data.data.greeting) || "fallback";
          document.getElementById("quote").textContent = msg;
          const done = document.createElement("div");
          done.id = "website-has-loaded";
          document.body.appendChild(done);
        }
      });
    </script>
  </body>
</html>`);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    const renderer = new HtmlRenderer();
    const pluginCacheDir = createTempDir("oph-openint-");
    try {
      const cfg = openintegrationPlugin.configSchema.parse({
        manifestUrl: `http://127.0.0.1:${port}/config.json`,
        settingsJson: JSON.stringify({ greeting: "Hello OpenPaper Hub" }),
        waitTimeoutMs: 5000,
      });

      const out = await openintegrationPlugin.render({
        instanceId: "test-openint",
        instanceName: "Test OpenInt",
        config: cfg,
        state: {},
        updateState: () => undefined,
        logicalWidth: 400,
        logicalHeight: 300,
        orientation: "landscape",
        device: null,
        mediaDir: pluginCacheDir,
        gphotosCacheDir: pluginCacheDir,
        pluginCacheDir,
        timezone: "Europe/Berlin",
        language: "en",
        htmlRenderer: renderer,
      });

      expect(out.kind).toBe("image");
      if (out.kind === "image") {
        expect(out.meta?.integrationName).toBe("Local Quote Card");
        const meta = await sharp(out.buffer).metadata();
        expect(meta.width).toBe(400);
        expect(meta.height).toBe(300);
      }
    } finally {
      await renderer.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("handles Quick Send upload/serve/clear and debounced buttonWakeupAction on gateway", async () => {
    const dir = createTempDir("oph-v060-app-");
    const ctx = await buildOpenPaperApp({
      configDir: path.join(dir, "config"),
      mediaDir: path.join(dir, "media"),
      publicBaseUrl: "http://127.0.0.1:8765",
      startWorker: false,
    });
    try {
      // Create two test modules & schedule rotation
      const mod1Res = await ctx.app.inject({
        method: "POST",
        url: "/api/modules",
        payload: { pluginId: "testcard", name: "Card One", config: {} },
      });
      const mod2Res = await ctx.app.inject({
        method: "POST",
        url: "/api/modules",
        payload: { pluginId: "testcard", name: "Card Two", config: {} },
      });
      const mod1 = mod1Res.json() as { id: string };
      const mod2 = mod2Res.json() as { id: string };

      const devices = ctx.repo.listDeviceRows();
      const dev = devices[0]!;
      await ctx.app.inject({
        method: "PATCH",
        url: `/api/devices/${dev.id}`,
        payload: { quietHoursEnabled: false },
      });
      for (const r of ctx.repo.listScheduleRulesForDevice(dev.id)) {
        await ctx.app.inject({ method: "DELETE", url: `/api/schedules/${r.id}` });
      }

      const rotRes = await ctx.app.inject({
        method: "POST",
        url: "/api/schedules",
        payload: {
          deviceId: dev.id,
          name: "Rotate Test",
          daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
          startTime: "00:00",
          endTime: "24:00",
          moduleInstanceIds: [mod1.id, mod2.id],
          rotationMode: "sequential",
          intervalSeconds: 3600,
          priority: 30,
          enabled: true,
        },
      });
      expect(rotRes.statusCode).toBe(201);
      const rotRule = rotRes.json() as { id: string };

      // 1. First timer wakeup serves mod1 & marks rotation served (index = 0)
      const firstWake = await ctx.app.inject({
        method: "GET",
        url: `/d/${dev.slug}/i.bmp`,
        headers: {
          "x-openpaper-wakeup": "timer",
          "x-openpaper-battery-millivolts": "4850",
        },
      });
      expect(firstWake.statusCode).toBe(200);
      expect(firstWake.rawPayload.subarray(0, 2).toString("ascii")).toBe("BM");

      const afterFirst = ctx.repo.getDeviceRowById(dev.id)!;
      expect(afterFirst.button_wakeup_action).toBe("rotate-next");
      const initialRuleIndex = ctx.repo.getScheduleRule(rotRule.id)!.rotationStep;
      expect(initialRuleIndex).toBe(0);

      // 2. Quick Send uploads a custom PNG by slug & by id, and temporarily overrides the display
      const qsPng = await sharp({
        create: { width: 120, height: 160, channels: 3, background: { r: 220, g: 30, b: 30 } },
      })
        .png()
        .toBuffer();

      const qsBySlugRes = await ctx.app.inject({
        method: "POST",
        url: `/api/devices/by-slug/${dev.slug}/quick-send`,
        payload: {
          imageDataBase64: `data:image/png;base64,${qsPng.toString("base64")}`,
          label: "Guest Welcome",
          fit: "cover",
          durationMinutes: 60,
          ditherPreset: "auto",
        },
      });
      expect(qsBySlugRes.statusCode).toBe(200);
      const qsBody = qsBySlugRes.json() as { quickSend: { active: boolean; label: string } | null };
      expect(qsBody.quickSend?.active).toBe(true);
      expect(qsBody.quickSend?.label).toBe("Guest Welcome");

      // Gateway serves Quick Send BMP (timer check) without disturbing button debounce state
      const qsFetch = await ctx.app.inject({
        method: "GET",
        url: `/d/${dev.slug}/i.bmp`,
        headers: { "x-openpaper-wakeup": "timer" },
      });
      expect(qsFetch.statusCode).toBe(200);
      const qsEtag = qsFetch.headers.etag;
      expect(ctx.repo.getScheduleRule(rotRule.id)!.rotationStep).toBe(0);

      // Clear Quick Send -> restores normal schedule cache
      const clearRes = await ctx.app.inject({
        method: "DELETE",
        url: `/api/devices/${dev.id}/quick-send`,
      });
      expect(clearRes.statusCode).toBe(200);
      const clearedBody = clearRes.json() as { quickSend: null };
      expect(clearedBody.quickSend).toBeNull();

      // 3. Real button wakeup advances rotation on first GET (0 -> 1), ignores duplicate GET within 10s
      const btn1 = await ctx.app.inject({
        method: "GET",
        url: `/d/${dev.slug}/i.bmp`,
        headers: { "x-openpaper-wakeup": "button" },
      });
      expect(btn1.statusCode).toBe(200);
      const btn1Etag = btn1.headers.etag;
      expect(btn1Etag).not.toBe(qsEtag);

      const idxAfterBtn1 = ctx.repo.getScheduleRule(rotRule.id)!.rotationStep;
      expect(idxAfterBtn1).toBe(1);

      // Simulated firmware duplicate second GET within 10s must NOT double-advance rotation
      const btn2 = await ctx.app.inject({
        method: "GET",
        url: `/d/${dev.slug}/i.bmp`,
        headers: { "x-openpaper-wakeup": "button" },
      });
      expect(btn2.statusCode).toBe(200);
      const idxAfterBtn2 = ctx.repo.getScheduleRule(rotRule.id)!.rotationStep;
      expect(idxAfterBtn2).toBe(1);

      // Verify telemetry logged the battery <= 4000 mV warning threshold cleanly
      const cutoffWake = await ctx.app.inject({
        method: "GET",
        url: `/d/${dev.slug}/i.bmp`,
        headers: { "x-openpaper-battery-millivolts": "3990" },
      });
      expect(cutoffWake.statusCode).toBe(200);
      const warnLogs = ctx.repo.querySystemLogs({ level: "warn", limit: 10 });
      expect(warnLogs.entries.some((e) => e.message.includes("4000 mV"))).toBe(true);
    } finally {
      await ctx.close();
    }
  });
});
