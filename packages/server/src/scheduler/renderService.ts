import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import {
  getLogicalDimensions,
  resolveDitherSettings,
  type DeviceDto,
  type DitherSettings,
  type DisplayModel,
  type OrientationMode,
} from "@openpaper/shared";
import type { AppConfig } from "../config.js";
import type { DeviceRow, HubRepository, RenderCacheRow } from "../db/repositories.js";
import type { HtmlRenderer } from "../imaging/htmlRenderer.js";
import { processImageToSpectra6 } from "../imaging/spectra6Pipeline.js";
import type { PluginRegistry } from "../plugins/registry.js";
import { escapeHtml } from "../plugins/utils/htmlHelpers.js";
import type { SecretManager } from "../security/secrets.js";
import {
  calculateNextWakeup,
  resolveActiveSchedule,
  simulate24HourTimeline,
  type ScheduleDeviceInput,
} from "./sleepCalculator.js";

function writeFileAtomic(targetPath: string, data: Buffer): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, data);
  fs.renameSync(tmpPath, targetPath);
}

export function rowToScheduleInput(row: DeviceRow): ScheduleDeviceInput {
  return {
    ecoModeEnabled: Boolean(row.eco_mode_enabled),
    ecoVoltageMv: row.eco_voltage_mv,
    ecoMultiplier: row.eco_multiplier,
    lastVoltageMv: row.last_voltage_mv,
    quietHoursEnabled: Boolean(row.quiet_hours_enabled),
    quietStart: row.quiet_start,
    quietEnd: row.quiet_end,
    defaultIntervalSec: row.default_interval_sec,
    pinnedModuleInstanceId: row.pinned_module_instance_id,
    pinnedUntil: row.pinned_until,
  };
}

export class RenderService {
  private readonly inFlightDevices = new Map<string, Promise<RenderCacheRow | null>>();
  private stopped = false;

  constructor(
    private readonly cfg: AppConfig,
    private readonly repo: HubRepository,
    private readonly registry: PluginRegistry,
    private readonly secrets: SecretManager,
    private readonly htmlRenderer: HtmlRenderer
  ) {}

  stop(): void {
    this.stopped = true;
  }

  async waitForInFlight(): Promise<void> {
    await Promise.allSettled(Array.from(this.inFlightDevices.values()));
  }

  buildEnrichedDeviceDto(row: DeviceRow, now = new Date()): DeviceDto {
    const rules = this.repo.listScheduleRulesForDevice(row.id);
    const scheduleInput = rowToScheduleInput(row);
    const pinnedRow = row.pinned_module_instance_id
      ? this.repo.getModuleInstanceRow(row.pinned_module_instance_id)
      : null;
    const selection = resolveActiveSchedule(
      scheduleInput,
      rules,
      now,
      this.cfg.timezone,
      pinnedRow?.name ?? null
    );
    const timeline = simulate24HourTimeline(scheduleInput, rules, now, this.cfg.timezone);
    return this.repo.toDeviceDto(row, {
      dailyWakeups: timeline.dailyWakeups,
      activeModuleName: selection.moduleName,
      activeModuleInstanceId: selection.moduleInstanceId,
      activeRotation: selection.rotation,
    });
  }

  getActivePlanForDevice(row: DeviceRow, now = new Date()) {
    const rules = this.repo.listScheduleRulesForDevice(row.id);
    const pinnedRow = row.pinned_module_instance_id
      ? this.repo.getModuleInstanceRow(row.pinned_module_instance_id)
      : null;
    return calculateNextWakeup(
      rowToScheduleInput(row),
      rules,
      now,
      this.cfg.timezone,
      pinnedRow?.name ?? null
    );
  }

  async ensureDeviceRendered(
    deviceId: string,
    force = false,
    referenceDate = new Date()
  ): Promise<RenderCacheRow | null> {
    if (this.stopped || !this.repo.isOpen()) {
      return null;
    }
    const existingFlight = this.inFlightDevices.get(deviceId);
    if (existingFlight) {
      return existingFlight;
    }

    const task = this.renderDeviceInternal(deviceId, force, referenceDate).finally(() => {
      this.inFlightDevices.delete(deviceId);
    });
    this.inFlightDevices.set(deviceId, task);
    return task;
  }

  private async renderDeviceInternal(
    deviceId: string,
    force: boolean,
    referenceDate = new Date()
  ): Promise<RenderCacheRow | null> {
    if (this.stopped || !this.repo.isOpen()) return null;
    const row = this.repo.getDeviceRowById(deviceId);
    if (!row) return null;

    const plan = this.getActivePlanForDevice(row, referenceDate);
    const dims = getLogicalDimensions(
      row.model,
      row.orientation_mode,
      row.last_orientation,
      row.landscape_rotation
    );

    const existingCache = this.repo.getRenderCache(deviceId);
    if (
      !force &&
      existingCache &&
      existingCache.module_instance_id === plan.selection.moduleInstanceId &&
      existingCache.orientation === dims.orientation &&
      fs.existsSync(existingCache.bmp_path) &&
      fs.existsSync(existingCache.preview_sim_path)
    ) {
      return existingCache;
    }

    const startMs = Date.now();
    let moduleRow = plan.selection.moduleInstanceId
      ? this.repo.getModuleInstanceRow(plan.selection.moduleInstanceId)
      : null;

    if (!moduleRow) {
      // Fallback to first enabled module if no rule matched
      moduleRow =
        this.repo.listModuleInstanceRows().find((m) => Boolean(m.enabled)) ?? null;
    }

    if (!moduleRow) {
      return existingCache;
    }

    const plugin = this.registry.get(moduleRow.plugin_id);
    if (!plugin) {
      throw new Error(`Unbekanntes Plugin: ${moduleRow.plugin_id}`);
    }

    const moduleDto = this.repo.rowToModuleDto(moduleRow);
    const decryptedConfig = this.secrets.decryptPluginConfig(
      moduleDto.config,
      plugin.manifest.fields
    );
    const parsedConfig = plugin.configSchema.parse(decryptedConfig);
    const ditherSettings = resolveDitherSettings(moduleDto.ditherSettings);

    let mutableState = { ...moduleDto.state };
    const deviceDto = this.buildEnrichedDeviceDto(row, referenceDate);
    const language = this.repo.getLanguage();

    try {
      const renderRes = await plugin.render({
        instanceId: moduleRow.id,
        instanceName: moduleRow.name,
        config: parsedConfig,
        state: mutableState,
        updateState: (patch) => {
          mutableState = { ...mutableState, ...patch };
        },
        logicalWidth: dims.logicalWidth,
        logicalHeight: dims.logicalHeight,
        orientation: dims.orientation,
        device: deviceDto,
        mediaDir: this.cfg.mediaDir,
        gphotosCacheDir: this.cfg.gphotosCacheDir,
        pluginCacheDir: this.cfg.pluginCacheDir,
        timezone: this.cfg.timezone,
        language,
        htmlRenderer: this.htmlRenderer,
      });

      this.repo.updateModuleState(moduleRow.id, mutableState);

      const rawBuffer =
        renderRes.kind === "html"
          ? await this.htmlRenderer.renderHtmlToPng(
              renderRes.html,
              dims.logicalWidth,
              dims.logicalHeight
            )
          : renderRes.buffer;

      const processed = await processImageToSpectra6(rawBuffer, {
        logicalWidth: dims.logicalWidth,
        logicalHeight: dims.logicalHeight,
        physicalRotation: dims.needsRotation,
        ditherSettings,
        fit: renderRes.kind === "image" ? renderRes.fit ?? "cover" : "cover",
      });

      const deviceRenderDir = path.join(this.cfg.rendersDir, deviceId);
      const bmpPath = path.join(deviceRenderDir, "image.bmp");
      const simPath = path.join(deviceRenderDir, "sim.png");
      const origPath = path.join(deviceRenderDir, "orig.png");

      writeFileAtomic(bmpPath, processed.bmpBuffer);
      writeFileAtomic(simPath, processed.simPngBuffer);
      writeFileAtomic(origPath, processed.origPngBuffer);

      const durationMs = Date.now() - startMs;
      const cacheRow: RenderCacheRow = {
        device_id: deviceId,
        module_instance_id: moduleRow.id,
        logical_width: dims.logicalWidth,
        logical_height: dims.logicalHeight,
        physical_width: dims.physicalWidth,
        physical_height: dims.physicalHeight,
        orientation: dims.orientation,
        etag: processed.etag,
        bmp_path: bmpPath,
        preview_sim_path: simPath,
        preview_orig_path: origPath,
        rendered_at: new Date().toISOString(),
        render_duration_ms: durationMs,
        meta_json: JSON.stringify(renderRes.meta ?? {}),
      };

      this.repo.upsertRenderCache(cacheRow);
      this.repo.addSystemLog({
        level: "info",
        category: "render",
        deviceId,
        message: `Rendered ${row.name} (${moduleRow.name}, ${dims.logicalWidth}x${dims.logicalHeight}, ${language.toUpperCase()}) in ${durationMs} ms`,
        details: {
          moduleInstanceId: moduleRow.id,
          pluginId: moduleRow.plugin_id,
          orientation: dims.orientation,
          language,
          durationMs,
          etag: processed.etag,
        },
      });
      return cacheRow;
    } catch (err) {
      this.repo.addSystemLog({
        level: "error",
        category: "render",
        deviceId,
        message: `Render failed for ${row.name} (${moduleRow.name}): ${
          err instanceof Error ? err.message : String(err)
        }`,
        details: {
          moduleInstanceId: moduleRow.id,
          pluginId: moduleRow.plugin_id,
          orientation: dims.orientation,
          language,
        },
      });
      throw err;
    }
  }

  async renderStandbyBmp(row: DeviceRow): Promise<{ bmpBuffer: Buffer; etag: string }> {
    const dims = getLogicalDimensions(
      row.model,
      row.orientation_mode,
      row.last_orientation,
      row.landscape_rotation
    );
    const lang = this.repo.getLanguage();
    const isEn = lang === "en";
    const isSmall = Math.min(dims.logicalWidth, dims.logicalHeight) <= 500;
    const nameHash = crypto.createHash("sha256").update(row.name).digest("hex").slice(0, 8);
    const base = path.join(
      this.cfg.rendersDir,
      row.id,
      `standby-${dims.orientation}-${dims.logicalWidth}x${dims.logicalHeight}-${lang}-${nameHash}`
    );
    const bmpPath = `${base}.bmp`;
    const etagPath = `${base}.etag`;

    if (fs.existsSync(bmpPath) && fs.existsSync(etagPath)) {
      const cachedEtag = fs.readFileSync(etagPath, "utf8").trim();
      if (cachedEtag) {
        return { bmpBuffer: fs.readFileSync(bmpPath), etag: cachedEtag };
      }
    }

    const titleText = isEn ? "No screen active" : "Keine Anzeige aktiv";
    const hintText = isEn
      ? "Open OpenPaper Hub -> Screens to create your first screen module."
      : "Lege im OpenPaper Hub unter „Anzeigen“ dein erstes Modul an.";
    const pad = isSmall ? 24 : 56;
    const swatches = ["#000000", "#FFFFFF", "#FF0000", "#FFFF00", "#0000FF", "#00FF00"];

    const html = `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${dims.logicalWidth}px;
    height: ${dims.logicalHeight}px;
    background: #FFFFFF;
    color: #000000;
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    overflow: hidden;
  }
  .wrap {
    width: 100%;
    height: 100%;
    padding: ${pad}px;
    display: flex;
  }
  .card {
    width: 100%;
    height: 100%;
    border: ${isSmall ? 3 : 5}px solid #000000;
    padding: ${isSmall ? 24 : 52}px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    border-bottom: 2px solid #000000;
    padding-bottom: ${isSmall ? 12 : 20}px;
    font-size: ${isSmall ? 14 : 22}px;
    font-weight: 800;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .center {
    text-align: center;
    padding: ${isSmall ? "12px 0" : "24px 0"};
  }
  h1 {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 28 : 54}px;
    font-weight: 900;
    line-height: 1.15;
    margin-bottom: ${isSmall ? 12 : 22}px;
  }
  p {
    font-size: ${isSmall ? 15 : 26}px;
    line-height: 1.45;
    max-width: 82%;
    margin: 0 auto;
  }
  .swatches {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: ${isSmall ? 8 : 14}px;
    padding-top: ${isSmall ? 12 : 20}px;
    border-top: 2px solid #000000;
  }
  .swatch {
    height: ${isSmall ? 14 : 24}px;
    border: 2px solid #000000;
  }
</style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="top">
        <span>OpenPaper Hub</span>
        <span>${escapeHtml(row.name)}</span>
      </div>
      <div class="center">
        <h1>${escapeHtml(titleText)}</h1>
        <p>${escapeHtml(hintText)}</p>
      </div>
      <div class="swatches">
        ${swatches.map((hex) => `<div class="swatch" style="background:${hex};"></div>`).join("")}
      </div>
    </div>
  </div>
</body>
</html>`;

    const svgFallback = `<svg width="${dims.logicalWidth}" height="${dims.logicalHeight}" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="#FFFFFF"/>
  <rect x="${pad}" y="${pad}" width="${dims.logicalWidth - pad * 2}" height="${dims.logicalHeight - pad * 2}" fill="#FFFFFF" stroke="#000000" stroke-width="4"/>
  <text x="${dims.logicalWidth / 2}" y="${Math.round(dims.logicalHeight * 0.44)}" text-anchor="middle" font-family="sans-serif" font-size="${isSmall ? 26 : 48}" font-weight="bold" fill="#000000">${escapeHtml(titleText)}</text>
  <text x="${dims.logicalWidth / 2}" y="${Math.round(dims.logicalHeight * 0.53)}" text-anchor="middle" font-family="sans-serif" font-size="${isSmall ? 14 : 24}" fill="#000000">${escapeHtml(row.name)}</text>
</svg>`;

    const rawBuffer = this.htmlRenderer.isAvailable()
      ? await this.htmlRenderer.renderHtmlToPng(html, dims.logicalWidth, dims.logicalHeight)
      : await sharp(Buffer.from(svgFallback)).png().toBuffer();

    const processed = await processImageToSpectra6(rawBuffer, {
      logicalWidth: dims.logicalWidth,
      logicalHeight: dims.logicalHeight,
      physicalRotation: dims.needsRotation,
      ditherSettings: resolveDitherSettings({ preset: "editorial-crisp" }),
      fit: "cover",
    });

    writeFileAtomic(bmpPath, processed.bmpBuffer);
    writeFileAtomic(etagPath, Buffer.from(processed.etag, "utf8"));
    return { bmpBuffer: processed.bmpBuffer, etag: processed.etag };
  }

  async renderAdHocModulePreview(params: {
    pluginId: string;
    instanceId?: string;
    instanceName?: string;
    config?: Record<string, unknown>;
    ditherSettings?: Partial<DitherSettings>;
    model?: DisplayModel;
    orientationMode?: OrientationMode;
  }): Promise<{
    simPngBase64: string;
    origPngBase64: string;
    logicalWidth: number;
    logicalHeight: number;
    durationMs: number;
    meta: Record<string, unknown>;
  }> {
    const startMs = Date.now();
    const plugin = this.registry.get(params.pluginId);
    if (!plugin) {
      throw new Error(`Plugin nicht gefunden: ${params.pluginId}`);
    }

    let baseConfig: Record<string, unknown> = {};
    let baseState: Record<string, unknown> = {};
    let baseDither: Partial<DitherSettings> = {
      preset: plugin.manifest.recommendedPreset,
    };
    let name = params.instanceName ?? plugin.manifest.name;

    if (params.instanceId) {
      const existing = this.repo.getModuleInstanceRow(params.instanceId);
      if (existing) {
        const dto = this.repo.rowToModuleDto(existing);
        baseConfig = dto.config;
        baseState = dto.state;
        baseDither = dto.ditherSettings;
        name = params.instanceName ?? existing.name;
      }
    }

    const mergedRawConfig = params.config
      ? this.secrets.mergeAndEncryptPluginConfig(
          baseConfig,
          params.config,
          plugin.manifest.fields
        )
      : baseConfig;
    const decrypted = this.secrets.decryptPluginConfig(
      mergedRawConfig,
      plugin.manifest.fields
    );
    const parsedConfig = plugin.configSchema.parse(decrypted);
    const ditherSettings = resolveDitherSettings({
      ...baseDither,
      ...params.ditherSettings,
    });

    const dims = getLogicalDimensions(
      params.model ?? "epd13",
      params.orientationMode ?? "portrait",
      0,
      90
    );

    const firstDeviceRow = this.repo.listDeviceRows()[0];
    const sampleDevice = firstDeviceRow
      ? this.buildEnrichedDeviceDto(firstDeviceRow)
      : null;

    const renderRes = await plugin.render({
      instanceId: params.instanceId ?? "preview",
      instanceName: name,
      config: parsedConfig,
      state: { ...baseState },
      updateState: () => undefined,
      logicalWidth: dims.logicalWidth,
      logicalHeight: dims.logicalHeight,
      orientation: dims.orientation,
      device: sampleDevice,
      mediaDir: this.cfg.mediaDir,
      gphotosCacheDir: this.cfg.gphotosCacheDir,
      pluginCacheDir: this.cfg.pluginCacheDir,
      timezone: this.cfg.timezone,
      language: this.repo.getLanguage(),
      htmlRenderer: this.htmlRenderer,
    });

    const rawBuffer =
      renderRes.kind === "html"
        ? await this.htmlRenderer.renderHtmlToPng(
            renderRes.html,
            dims.logicalWidth,
            dims.logicalHeight
          )
        : renderRes.buffer;

    const processed = await processImageToSpectra6(rawBuffer, {
      logicalWidth: dims.logicalWidth,
      logicalHeight: dims.logicalHeight,
      physicalRotation: dims.needsRotation,
      ditherSettings,
      fit: renderRes.kind === "image" ? renderRes.fit ?? "cover" : "cover",
    });

    return {
      simPngBase64: processed.simPngBuffer.toString("base64"),
      origPngBase64: processed.origPngBuffer.toString("base64"),
      logicalWidth: dims.logicalWidth,
      logicalHeight: dims.logicalHeight,
      durationMs: Date.now() - startMs,
      meta: renderRes.meta ?? {},
    };
  }

  async syncModuleInstance(instanceId: string): Promise<{ syncedCount: number; message: string }> {
    const row = this.repo.getModuleInstanceRow(instanceId);
    if (!row) {
      throw new Error("Modul-Instanz nicht gefunden.");
    }
    const plugin = this.registry.get(row.plugin_id);
    if (!plugin || !plugin.sync) {
      return { syncedCount: 0, message: "Dieses Modul unterstützt keine Synchronisation." };
    }
    const dto = this.repo.rowToModuleDto(row);
    const decrypted = this.secrets.decryptPluginConfig(dto.config, plugin.manifest.fields);
    const parsed = plugin.configSchema.parse(decrypted);
    let mutableState = { ...dto.state };

    try {
      const result = await plugin.sync({
        instanceId: row.id,
        instanceName: row.name,
        config: parsed,
        state: mutableState,
        updateState: (patch) => {
          mutableState = { ...mutableState, ...patch };
        },
        gphotosCacheDir: this.cfg.gphotosCacheDir,
        htmlRenderer: this.htmlRenderer,
      });

      this.repo.updateModuleState(row.id, mutableState);
      this.repo.invalidateRenderCachesUsingModule(row.id);
      this.repo.addSystemLog({
        level: "info",
        category: "module",
        message: `Synced module "${row.name}": ${result.message}`,
        details: { moduleInstanceId: row.id, pluginId: row.plugin_id, syncedCount: result.syncedCount },
      });
      return result;
    } catch (err) {
      this.repo.addSystemLog({
        level: "error",
        category: "module",
        message: `Sync failed for module "${row.name}": ${
          err instanceof Error ? err.message : String(err)
        }`,
        details: { moduleInstanceId: row.id, pluginId: row.plugin_id },
      });
      throw err;
    }
  }
}
