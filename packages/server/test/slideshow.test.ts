import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import { HtmlRenderer } from "../src/imaging/htmlRenderer.js";
import { slideshowPlugin } from "../src/plugins/slideshow/index.js";

const tmpDirs: string[] = [];

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("slideshowPlugin", () => {
  it("filters portrait photos and renders passepartout frames sequentially", async () => {
    const tmpMedia = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-media-"));
    const tmpGphotos = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-gp-"));
    tmpDirs.push(tmpMedia, tmpGphotos);

    // 1 landscape image + 2 portrait images
    await sharp({
      create: { width: 800, height: 600, channels: 3, background: { r: 220, g: 80, b: 60 } },
    })
      .jpeg()
      .toFile(path.join(tmpMedia, "landscape.jpg"));

    await sharp({
      create: { width: 600, height: 800, channels: 3, background: { r: 40, g: 120, b: 220 } },
    })
      .jpeg()
      .toFile(path.join(tmpMedia, "portrait1.jpg"));

    await sharp({
      create: { width: 600, height: 900, channels: 3, background: { r: 60, g: 180, b: 90 } },
    })
      .jpeg()
      .toFile(path.join(tmpMedia, "portrait2.jpg"));

    let state: Record<string, unknown> = {};
    const htmlRenderer = new HtmlRenderer(null);

    const cfg = slideshowPlugin.configSchema.parse({
      source: "local",
      order: "sequential",
      orientationFilter: "only-matching",
      fitMode: "contain-passepartout",
      showCaption: true,
    });

    const first = await slideshowPlugin.render({
      instanceId: "s1",
      instanceName: "Test Slideshow",
      config: cfg,
      state,
      updateState: (patch) => {
        state = { ...state, ...patch };
      },
      logicalWidth: 1200,
      logicalHeight: 1600,
      orientation: "portrait",
      device: null,
      mediaDir: tmpMedia,
      gphotosCacheDir: tmpGphotos,
      pluginCacheDir: tmpGphotos,
      timezone: "Europe/Berlin",
      language: "de",
      htmlRenderer,
    });

    expect(first.kind).toBe("image");
    if (first.kind === "image") {
      const meta = await sharp(first.buffer).metadata();
      expect(meta.width).toBe(1200);
      expect(meta.height).toBe(1600);
      expect(first.meta?.fileName).toBe("portrait1.jpg");
      expect(first.meta?.poolCount).toBe(2);
    }

    const second = await slideshowPlugin.render({
      instanceId: "s1",
      instanceName: "Test Slideshow",
      config: cfg,
      state,
      updateState: (patch) => {
        state = { ...state, ...patch };
      },
      logicalWidth: 1200,
      logicalHeight: 1600,
      orientation: "portrait",
      device: null,
      mediaDir: tmpMedia,
      gphotosCacheDir: tmpGphotos,
      pluginCacheDir: tmpGphotos,
      timezone: "Europe/Berlin",
      language: "de",
      htmlRenderer,
    });

    expect(second.kind).toBe("image");
    if (second.kind === "image") {
      expect(second.meta?.fileName).toBe("portrait2.jpg");
    }
  });
});
