import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import type {
  AppLanguage,
  DeviceDto,
  DitherSettings,
  DisplayModel,
  LogicalDimensions,
  OrientationMode,
} from "@openpaper/shared";
import { getLogicalDimensions, resolveDitherSettings } from "@openpaper/shared";
import type { AppConfig } from "../config.js";
import {
  safeJsonParse,
  type DeviceRow,
  type HubRepository,
  type RenderCacheRow,
} from "../db/repositories.js";
import type { HtmlRenderer } from "../imaging/htmlRenderer.js";
import { processImageToSpectra6, type Spectra6PipelineResult } from "../imaging/spectra6Pipeline.js";
import type { PluginRegistry } from "../plugins/registry.js";
import { escapeHtml, truncateText } from "../plugins/utils/htmlHelpers.js";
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

export type StandbyReason = "no-modules" | "no-active-schedule";

const STANDBY_SWATCHES = ["#000000", "#FFFFFF", "#FF0000", "#FFFF00", "#0000FF", "#00FF00"] as const;

/**
 * Generates a crisp, zero-Chromium Spectra-6 Standby SVG matching the Dashboard FrameMockup.
 */
export function buildStandbySvg(params: {
  width: number;
  height: number;
  deviceName: string;
  lang: AppLanguage;
  reason: StandbyReason;
}): string {
  const { width, height, deviceName, lang, reason } = params;
  const isEn = lang === "en";
  const isSmall = Math.min(width, height) <= 500;
  const titleText = isEn ? "No screen active" : "Keine Anzeige aktiv";

  const [hintLine1, hintLine2] =
    reason === "no-modules"
      ? isEn
        ? ["Open OpenPaper Hub -> Screens", "to create your first screen."]
        : ["Lege im OpenPaper Hub unter \u201EAnzeigen\u201C", "dein erstes Modul an."]
      : isEn
        ? ["Enable a rule under Schedules", "or pin a screen to this frame."]
        : ["Aktiviere unter \u201EZeitpl\u00E4ne\u201C eine Regel", "oder pinne eine Anzeige an."];

  const swW = isSmall ? 26 : 50;
  const swH = isSmall ? 18 : 34;
  const swGap = isSmall ? 8 : 14;
  const swRx = isSmall ? 2 : 4;
  const strokeW = isSmall ? 2 : 3;
  const totalSwW = STANDBY_SWATCHES.length * swW + (STANDBY_SWATCHES.length - 1) * swGap;
  const swStartX = Math.round((width - totalSwW) / 2);

  const centerY = Math.round(height * 0.46);
  const swatchY = centerY - (isSmall ? 68 : 124);
  const titleY = centerY - (isSmall ? 4 : 6);
  const titleSize = isSmall ? 28 : 54;
  const hintSize = isSmall ? 16 : 30;
  const hintLineGap = isSmall ? 24 : 44;
  const hintY = centerY + (isSmall ? 34 : 58);

  const pad = isSmall ? 24 : 56;
  const footerY = height - pad;
  const lineY = footerY - (isSmall ? 24 : 42);
  const footerSize = isSmall ? 13 : 22;
  const footerText = `OpenPaper Hub \u00B7 ${truncateText(deviceName, 28)}`;

  const swatchRects = STANDBY_SWATCHES.map((hex, i) => {
    const x = swStartX + i * (swW + swGap);
    return `<rect x="${x}" y="${swatchY}" width="${swW}" height="${swH}" rx="${swRx}" fill="${hex}" stroke="#000000" stroke-width="${strokeW}"/>`;
  }).join("\n  ");

  const fontStack = "Noto Sans, DejaVu Sans, Liberation Sans, sans-serif";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="#FFFFFF"/>
  ${swatchRects}
  <text x="${width / 2}" y="${titleY}" text-anchor="middle" font-family="${fontStack}" font-size="${titleSize}" font-weight="700" fill="#000000">${escapeHtml(titleText)}</text>
  <text x="${width / 2}" y="${hintY}" text-anchor="middle" font-family="${fontStack}" font-size="${hintSize}" fill="#000000">
    <tspan x="${width / 2}" dy="0">${escapeHtml(hintLine1)}</tspan>
    <tspan x="${width / 2}" dy="${hintLineGap}">${escapeHtml(hintLine2)}</tspan>
  </text>
  <line x1="${pad}" y1="${lineY}" x2="${width - pad}" y2="${lineY}" stroke="#000000" stroke-width="${isSmall ? 1 : 2}"/>
  <text x="${width / 2}" y="${footerY}" text-anchor="middle" font-family="${fontStack}" font-size="${footerSize}" font-weight="700" fill="#000000">${escapeHtml(footerText)}</text>
</svg>`;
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
    const selectedModRow = selection.moduleInstanceId
      ? this.repo.getModuleInstanceRow(selection.moduleInstanceId)
      : null;
    const hasActiveModule = Boolean(selectedModRow && selectedModRow.enabled);
    const timeline = simulate24HourTimeline(scheduleInput, rules, now, this.cfg.timezone);
    return this.repo.toDeviceDto(row, {
      dailyWakeups: timeline.dailyWakeups,
      activeModuleName: hasActiveModule ? selection.moduleName : null,
      activeModuleInstanceId: hasActiveModule ? selection.moduleInstanceId : null,
      activeRotation: hasActiveModule ? selection.rotation : null,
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
    if (force) {
      while (this.inFlightDevices.has(deviceId)) {
        await this.inFlightDevices.get(deviceId)?.catch(() => undefined);
        if (this.stopped || !this.repo.isOpen()) {
          return null;
        }
      }
    } else {
      const existingFlight = this.inFlightDevices.get(deviceId);
      if (existingFlight) {
        return existingFlight;
      }
    }

    let task!: Promise<RenderCacheRow | null>;
    task = this.renderDeviceInternal(deviceId, force, referenceDate).finally(() => {
      if (this.inFlightDevices.get(deviceId) === task) {
        this.inFlightDevices.delete(deviceId);
      }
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

    const startMs = Date.now();
    const candidateModuleRow = plan.selection.moduleInstanceId
      ? this.repo.getModuleInstanceRow(plan.selection.moduleInstanceId)
      : null;
    const moduleRow =
      candidateModuleRow && Boolean(candidateModuleRow.enabled) ? candidateModuleRow : null;

    const existingCache = this.repo.getRenderCache(deviceId);
    const language = this.repo.getLanguage();

    if (row.quick_send_path) {
      const quickSendExpired =
        row.quick_send_until !== null &&
        new Date(row.quick_send_until).getTime() <= referenceDate.getTime();
      const quickSendFileExists = fs.existsSync(row.quick_send_path);

      if (quickSendExpired || !quickSendFileExists) {
        this.repo.setDeviceQuickSend(row.id, null);
        if (quickSendFileExists) {
          try {
            fs.unlinkSync(row.quick_send_path);
          } catch {
            // ignore cleanup errors
          }
        }
        this.repo.addSystemLog({
          level: "info",
          category: "device",
          deviceId,
          message: `Quick Send ${quickSendExpired ? "expired" : "file missing"} for ${row.name}; returning to schedule`,
        });
      } else {
        const fit = row.quick_send_fit === "cover" ? "cover" : "contain";
        const preset = resolveDitherSettings({ preset: row.quick_send_preset });
        const fileStat = fs.statSync(row.quick_send_path);
        const quickSendKey = `${dims.orientation}:${dims.logicalWidth}x${dims.logicalHeight}:${dims.needsRotation}:${fit}:${preset.preset}:${row.quick_send_label ?? ""}:${row.quick_send_until ?? "indefinite"}:${fileStat.mtimeMs}:${fileStat.size}`;
        const existingMeta = existingCache
          ? safeJsonParse<Record<string, unknown>>(existingCache.meta_json, {})
          : {};

        if (
          !force &&
          existingCache &&
          existingCache.module_instance_id === null &&
          existingMeta.quickSend === true &&
          existingMeta.quickSendKey === quickSendKey &&
          fs.existsSync(existingCache.bmp_path) &&
          fs.existsSync(existingCache.preview_sim_path) &&
          fs.existsSync(existingCache.preview_orig_path)
        ) {
          return existingCache;
        }

        const rawBuf = fs.readFileSync(row.quick_send_path);
        const processed = await processImageToSpectra6(rawBuf, {
          logicalWidth: dims.logicalWidth,
          logicalHeight: dims.logicalHeight,
          physicalRotation: dims.needsRotation,
          displayModel: row.model,
          ditherSettings: preset,
          fit,
        });
        const cacheRow = this.writeAndUpsertRenderCache({
          deviceId,
          moduleInstanceId: null,
          dims,
          processed,
          startMs,
          meta: {
            quickSend: true,
            quickSendLabel: row.quick_send_label ?? "",
            quickSendUntil: row.quick_send_until,
            quickSendKey,
          },
        });
        this.repo.addSystemLog({
          level: "info",
          category: "render",
          deviceId,
          message: `Rendered ${row.name} (Quick Send${row.quick_send_label ? `: ${row.quick_send_label}` : ""}, ${dims.logicalWidth}x${dims.logicalHeight}) in ${cacheRow.render_duration_ms} ms`,
          details: {
            quickSend: true,
            label: row.quick_send_label || null,
            orientation: dims.orientation,
            durationMs: cacheRow.render_duration_ms,
            etag: processed.etag,
          },
        });
        return cacheRow;
      }
    }

    if (moduleRow === null) {
      const hasEnabledModules = this.repo
        .listModuleInstanceRows()
        .some((m) => Boolean(m.enabled));
      const standbyReason: StandbyReason = hasEnabledModules
        ? "no-active-schedule"
        : "no-modules";
      const standbyKey = `${dims.orientation}:${dims.logicalWidth}x${dims.logicalHeight}:${dims.needsRotation}:${language}:${standbyReason}:${row.name}`;
      const existingMeta = existingCache
        ? safeJsonParse<Record<string, unknown>>(existingCache.meta_json, {})
        : {};

      if (
        !force &&
        existingCache &&
        existingCache.module_instance_id === null &&
        existingMeta.standby === true &&
        existingMeta.standbyKey === standbyKey &&
        fs.existsSync(existingCache.bmp_path) &&
        fs.existsSync(existingCache.preview_sim_path) &&
        fs.existsSync(existingCache.preview_orig_path)
      ) {
        return existingCache;
      }

      const processed = await this.renderStandbyAssets(row, dims, language, standbyReason);
      const cacheRow = this.writeAndUpsertRenderCache({
        deviceId,
        moduleInstanceId: null,
        dims,
        processed,
        startMs,
        meta: { standby: true, standbyReason, standbyKey },
      });
      this.repo.addSystemLog({
        level: "info",
        category: "render",
        deviceId,
        message: `Rendered ${row.name} (Standby: ${standbyReason}, ${dims.logicalWidth}x${dims.logicalHeight}, ${language.toUpperCase()}) in ${cacheRow.render_duration_ms} ms`,
        details: {
          standby: true,
          standbyReason,
          orientation: dims.orientation,
          language,
          durationMs: cacheRow.render_duration_ms,
          etag: processed.etag,
        },
      });
      return cacheRow;
    }

    if (
      !force &&
      existingCache &&
      existingCache.module_instance_id === moduleRow.id &&
      existingCache.orientation === dims.orientation &&
      existingCache.logical_width === dims.logicalWidth &&
      existingCache.logical_height === dims.logicalHeight &&
      fs.existsSync(existingCache.bmp_path) &&
      fs.existsSync(existingCache.preview_sim_path) &&
      fs.existsSync(existingCache.preview_orig_path)
    ) {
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
        displayModel: row.model,
        ditherSettings,
        fit: renderRes.kind === "image" ? renderRes.fit ?? "cover" : "cover",
      });

      const rescueMeta = processed.diagnostics?.rescueApplied
        ? { imageRescue: processed.diagnostics }
        : {};
      const cacheRow = this.writeAndUpsertRenderCache({
        deviceId,
        moduleInstanceId: moduleRow.id,
        dims,
        processed,
        startMs,
        meta: { ...(renderRes.meta ?? {}), ...rescueMeta },
      });
      this.repo.addSystemLog({
        level: "info",
        category: "render",
        deviceId,
        message: `Rendered ${row.name} (${moduleRow.name}, ${dims.logicalWidth}x${dims.logicalHeight}, ${language.toUpperCase()}) in ${cacheRow.render_duration_ms} ms`,
        details: {
          moduleInstanceId: moduleRow.id,
          pluginId: moduleRow.plugin_id,
          orientation: dims.orientation,
          language,
          durationMs: cacheRow.render_duration_ms,
          etag: processed.etag,
          ...rescueMeta,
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

  private writeAndUpsertRenderCache(params: {
    deviceId: string;
    moduleInstanceId: string | null;
    dims: LogicalDimensions;
    processed: Spectra6PipelineResult;
    startMs: number;
    meta: Record<string, unknown>;
  }): RenderCacheRow {
    const deviceRenderDir = path.join(this.cfg.rendersDir, params.deviceId);
    const bmpPath = path.join(deviceRenderDir, "image.bmp");
    const simPath = path.join(deviceRenderDir, "sim.png");
    const origPath = path.join(deviceRenderDir, "orig.png");

    writeFileAtomic(bmpPath, params.processed.bmpBuffer);
    writeFileAtomic(simPath, params.processed.simPngBuffer);
    writeFileAtomic(origPath, params.processed.origPngBuffer);

    const cacheRow: RenderCacheRow = {
      device_id: params.deviceId,
      module_instance_id: params.moduleInstanceId,
      logical_width: params.dims.logicalWidth,
      logical_height: params.dims.logicalHeight,
      physical_width: params.dims.physicalWidth,
      physical_height: params.dims.physicalHeight,
      orientation: params.dims.orientation,
      etag: params.processed.etag,
      bmp_path: bmpPath,
      preview_sim_path: simPath,
      preview_orig_path: origPath,
      rendered_at: new Date().toISOString(),
      render_duration_ms: Date.now() - params.startMs,
      meta_json: JSON.stringify(params.meta),
    };

    this.repo.upsertRenderCache(cacheRow);
    return cacheRow;
  }

  private async renderStandbyAssets(
    row: DeviceRow,
    dims: LogicalDimensions,
    lang: AppLanguage,
    reason: StandbyReason
  ): Promise<Spectra6PipelineResult> {
    const svg = buildStandbySvg({
      width: dims.logicalWidth,
      height: dims.logicalHeight,
      deviceName: row.name,
      lang,
      reason,
    });
    const rawBuffer = await sharp(Buffer.from(svg, "utf8")).png().toBuffer();
    return processImageToSpectra6(rawBuffer, {
      logicalWidth: dims.logicalWidth,
      logicalHeight: dims.logicalHeight,
      physicalRotation: dims.needsRotation,
      displayModel: row.model,
      ditherSettings: resolveDitherSettings({ preset: "editorial-crisp" }),
      fit: "cover",
    });
  }

  async renderStandbyBmp(
    row: DeviceRow,
    reasonOverride?: StandbyReason
  ): Promise<{ bmpBuffer: Buffer; etag: string }> {
    const dims = getLogicalDimensions(
      row.model,
      row.orientation_mode,
      row.last_orientation,
      row.landscape_rotation
    );
    const lang = this.repo.getLanguage();
    const hasEnabledModules = this.repo
      .listModuleInstanceRows()
      .some((m) => Boolean(m.enabled));
    const reason = reasonOverride ?? (hasEnabledModules ? "no-active-schedule" : "no-modules");
    const nameHash = crypto.createHash("sha256").update(row.name).digest("hex").slice(0, 8);
    const base = path.join(
      this.cfg.rendersDir,
      row.id,
      `standby-${dims.orientation}-${dims.logicalWidth}x${dims.logicalHeight}-${lang}-${reason}-${nameHash}`
    );
    const bmpPath = `${base}.bmp`;
    const etagPath = `${base}.etag`;

    if (fs.existsSync(bmpPath) && fs.existsSync(etagPath)) {
      const cachedEtag = fs.readFileSync(etagPath, "utf8").trim();
      if (cachedEtag) {
        return { bmpBuffer: fs.readFileSync(bmpPath), etag: cachedEtag };
      }
    }

    const processed = await this.renderStandbyAssets(row, dims, lang, reason);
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
      displayModel: params.model ?? "epd13",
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
