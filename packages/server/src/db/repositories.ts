import crypto from "node:crypto";
import type Database from "better-sqlite3";
import {
  AppLanguageSchema,
  DitherPresetSchema,
  DitherSettingsSchema,
  estimateBatteryStatus,
  resolveDitherSettings,
  resolveFrameColorForModel,
  type AppLanguage,
  type ButtonWakeupAction,
  type DeviceActiveRotationDto,
  type DeviceCreateInput,
  type DeviceDto,
  type DeviceQuickSendDto,
  type DeviceRenderInfo,
  type DeviceUpdateInput,
  type DitherPreset,
  type ModuleInstanceCreateInput,
  type ModuleInstanceDto,
  type ModuleInstanceUpdateInput,
  type RotationMode,
  type ScheduleRuleCreateInput,
  type ScheduleRuleDto,
  type ScheduleRuleModuleRef,
  type ScheduleRuleUpdateInput,
  type SystemLogCategory,
  type SystemLogEntryDto,
  type SystemLogLevel,
  type SystemLogsResponseDto,
  type TelemetryLogDto,
} from "@openpaper/shared";
import type { SecretManager } from "../security/secrets.js";

export interface DeviceRow {
  id: string;
  slug: string;
  name: string;
  model: "epd13" | "epd7";
  frame_color: string;
  orientation_mode: "portrait" | "landscape" | "auto";
  landscape_rotation: 90 | 270;
  battery_chemistry: "nimh" | "alkaline";
  eco_mode_enabled: number;
  eco_voltage_mv: number;
  eco_multiplier: number;
  quiet_hours_enabled: number;
  quiet_start: string;
  quiet_end: string;
  default_interval_sec: number;
  motion_wakeup: number;
  auto_rotation: number;
  button_wakeup_action: ButtonWakeupAction;
  quick_send_path: string | null;
  quick_send_label: string | null;
  quick_send_fit: "contain" | "cover";
  quick_send_preset: DitherPreset;
  quick_send_until: string | null;
  http_auth_user: string;
  http_auth_password_enc: string;
  pinned_module_instance_id: string | null;
  pinned_until: string | null;
  last_seen_at: string | null;
  last_wakeup_reason: string | null;
  last_voltage_mv: number | null;
  last_rssi: number | null;
  last_firmware_version: string | null;
  last_orientation: number | null;
  last_usb_connected: number | null;
  last_charging: number | null;
  last_sleep_seconds: number | null;
  next_expected_wake_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ModuleInstanceRow {
  id: string;
  plugin_id: string;
  name: string;
  config_json: string;
  dither_settings_json: string;
  enabled: number;
  state_json: string;
  created_at: string;
  updated_at: string;
}

export interface ScheduleRuleRow {
  id: string;
  device_id: string;
  name: string;
  module_instance_id: string;
  module_instance_ids_json: string;
  rotation_mode: string;
  rotation_step: number;
  rotation_last_served_at: string | null;
  priority: number;
  enabled: number;
  days_of_week_json: string;
  start_time: string;
  end_time: string;
  interval_seconds: number;
  created_at: string;
  updated_at: string;
}

export interface RenderCacheRow {
  device_id: string;
  module_instance_id: string | null;
  logical_width: number;
  logical_height: number;
  physical_width: number;
  physical_height: number;
  orientation: "portrait" | "landscape";
  etag: string;
  bmp_path: string;
  preview_sim_path: string;
  preview_orig_path: string;
  rendered_at: string;
  render_duration_ms: number;
  meta_json: string;
}

export class HubRepository {
  constructor(
    private readonly db: Database.Database,
    private readonly secrets: SecretManager
  ) {}

  isOpen(): boolean {
    return this.db.open;
  }

  // --- Devices ---

  listDeviceRows(): DeviceRow[] {
    return this.db
      .prepare("SELECT * FROM devices ORDER BY created_at ASC")
      .all() as DeviceRow[];
  }

  getDeviceRowById(id: string): DeviceRow | null {
    return (
      (this.db.prepare("SELECT * FROM devices WHERE id = ?").get(id) as DeviceRow | undefined) ??
      null
    );
  }

  getDeviceRowBySlug(slug: string): DeviceRow | null {
    return (
      (this.db
        .prepare("SELECT * FROM devices WHERE slug = ?")
        .get(slug) as DeviceRow | undefined) ?? null
    );
  }

  toDeviceDto(
    row: DeviceRow,
    extras?: {
      dailyWakeups?: number;
      activeModuleName?: string | null;
      activeModuleInstanceId?: string | null;
      activeRotation?: DeviceActiveRotationDto | null;
      renderCache?: RenderCacheRow | null;
    }
  ): DeviceDto {
    const dailyWakeups = extras?.dailyWakeups ?? 24;
    const battery = estimateBatteryStatus(
      row.last_voltage_mv,
      row.battery_chemistry,
      dailyWakeups,
      row.eco_voltage_mv
    );

    const cacheRow = extras?.renderCache ?? this.getRenderCache(row.id);
    const renderCache: DeviceRenderInfo | null = cacheRow
      ? {
          etag: cacheRow.etag,
          renderedAt: cacheRow.rendered_at,
          renderDurationMs: cacheRow.render_duration_ms,
          logicalWidth: cacheRow.logical_width,
          logicalHeight: cacheRow.logical_height,
          orientation: cacheRow.orientation,
          moduleInstanceId: cacheRow.module_instance_id,
          meta: safeJsonParse<Record<string, unknown>>(cacheRow.meta_json, {}),
        }
      : null;

    const quickSendValidUntil =
      row.quick_send_until === null || new Date(row.quick_send_until).getTime() > Date.now();
    const quickSend: DeviceQuickSendDto | null =
      row.quick_send_path && quickSendValidUntil
        ? {
            active: true,
            label: row.quick_send_label || "",
            fit: row.quick_send_fit === "cover" ? "cover" : "contain",
            preset: DitherPresetSchema.catch("auto").parse(row.quick_send_preset),
            until: row.quick_send_until,
          }
        : null;

    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      model: row.model,
      frameColor: resolveFrameColorForModel(row.model, row.frame_color),
      orientationMode: row.orientation_mode,
      landscapeRotation: row.landscape_rotation,
      batteryChemistry: row.battery_chemistry,
      ecoModeEnabled: Boolean(row.eco_mode_enabled),
      ecoVoltageMv: row.eco_voltage_mv,
      ecoMultiplier: row.eco_multiplier,
      quietHoursEnabled: Boolean(row.quiet_hours_enabled),
      quietStart: row.quiet_start,
      quietEnd: row.quiet_end,
      defaultIntervalSec: row.default_interval_sec,
      motionWakeup: Boolean(row.motion_wakeup),
      autoRotation: Boolean(row.auto_rotation),
      buttonWakeupAction: row.button_wakeup_action || "rotate-next",
      quickSend,
      httpAuthUser: row.http_auth_user,
      hasHttpAuthPassword: row.http_auth_password_enc.length > 0,
      pinnedModuleInstanceId: row.pinned_module_instance_id,
      pinnedUntil: row.pinned_until,
      lastSeenAt: row.last_seen_at,
      lastWakeupReason: row.last_wakeup_reason,
      lastVoltageMv: row.last_voltage_mv,
      lastRssi: row.last_rssi,
      lastFirmwareVersion: row.last_firmware_version,
      lastOrientation: row.last_orientation,
      lastUsbConnected:
        row.last_usb_connected === null ? null : Boolean(row.last_usb_connected),
      lastCharging: row.last_charging === null ? null : Boolean(row.last_charging),
      lastSleepSeconds: row.last_sleep_seconds,
      nextExpectedWakeAt: row.next_expected_wake_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      battery,
      dailyWakeups,
      activeModuleName: extras?.activeModuleName ?? null,
      activeModuleInstanceId: extras?.activeModuleInstanceId ?? null,
      activeRotation: extras?.activeRotation ?? null,
      renderCache,
    };
  }

  createDevice(input: DeviceCreateInput): DeviceRow {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const passEnc = input.httpAuthPassword ? this.secrets.encrypt(input.httpAuthPassword) : "";
    const resolvedColor = resolveFrameColorForModel(input.model, input.frameColor);
    this.db
      .prepare(
        `INSERT INTO devices (
          id, slug, name, model, frame_color, orientation_mode, landscape_rotation,
          battery_chemistry, eco_mode_enabled, eco_voltage_mv, eco_multiplier,
          quiet_hours_enabled, quiet_start, quiet_end, default_interval_sec,
          motion_wakeup, auto_rotation, button_wakeup_action, http_auth_user, http_auth_password_enc,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.slug.toLowerCase(),
        input.name,
        input.model,
        resolvedColor,
        input.orientationMode,
        input.landscapeRotation,
        input.batteryChemistry,
        input.ecoModeEnabled ? 1 : 0,
        input.ecoVoltageMv,
        input.ecoMultiplier,
        input.quietHoursEnabled ? 1 : 0,
        input.quietStart,
        input.quietEnd,
        input.defaultIntervalSec,
        input.motionWakeup ? 1 : 0,
        input.autoRotation ? 1 : 0,
        input.buttonWakeupAction ?? "rotate-next",
        input.httpAuthUser,
        passEnc,
        now,
        now
      );
    return this.getDeviceRowById(id)!;
  }

  updateDevice(id: string, input: DeviceUpdateInput): DeviceRow | null {
    const existing = this.getDeviceRowById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const passEnc =
      input.httpAuthPassword !== undefined
        ? input.httpAuthPassword === ""
          ? ""
          : this.secrets.encrypt(input.httpAuthPassword)
        : existing.http_auth_password_enc;
    const nextModel = input.model ?? existing.model;
    const nextColor = resolveFrameColorForModel(
      nextModel,
      input.frameColor ?? existing.frame_color
    );

    this.db
      .prepare(
        `UPDATE devices SET
          slug = ?, name = ?, model = ?, frame_color = ?, orientation_mode = ?, landscape_rotation = ?,
          battery_chemistry = ?, eco_mode_enabled = ?, eco_voltage_mv = ?, eco_multiplier = ?,
          quiet_hours_enabled = ?, quiet_start = ?, quiet_end = ?, default_interval_sec = ?,
          motion_wakeup = ?, auto_rotation = ?, button_wakeup_action = ?, http_auth_user = ?, http_auth_password_enc = ?,
          updated_at = ?
         WHERE id = ?`
      )
      .run(
        (input.slug ?? existing.slug).toLowerCase(),
        input.name ?? existing.name,
        nextModel,
        nextColor,
        input.orientationMode ?? existing.orientation_mode,
        input.landscapeRotation ?? existing.landscape_rotation,
        input.batteryChemistry ?? existing.battery_chemistry,
        (input.ecoModeEnabled ?? Boolean(existing.eco_mode_enabled)) ? 1 : 0,
        input.ecoVoltageMv ?? existing.eco_voltage_mv,
        input.ecoMultiplier ?? existing.eco_multiplier,
        (input.quietHoursEnabled ?? Boolean(existing.quiet_hours_enabled)) ? 1 : 0,
        input.quietStart ?? existing.quiet_start,
        input.quietEnd ?? existing.quiet_end,
        input.defaultIntervalSec ?? existing.default_interval_sec,
        (input.motionWakeup ?? Boolean(existing.motion_wakeup)) ? 1 : 0,
        (input.autoRotation ?? Boolean(existing.auto_rotation)) ? 1 : 0,
        input.buttonWakeupAction ?? existing.button_wakeup_action ?? "rotate-next",
        input.httpAuthUser ?? existing.http_auth_user,
        passEnc,
        now,
        id
      );

    return this.getDeviceRowById(id);
  }

  deleteDevice(id: string): boolean {
    const res = this.db.prepare("DELETE FROM devices WHERE id = ?").run(id);
    return res.changes > 0;
  }

  setDevicePin(
    id: string,
    moduleInstanceId: string | null,
    durationMinutes?: number
  ): DeviceRow | null {
    const existing = this.getDeviceRowById(id);
    if (!existing) return null;
    const now = new Date();
    const pinnedUntil =
      moduleInstanceId && durationMinutes && durationMinutes > 0
        ? new Date(now.getTime() + durationMinutes * 60_000).toISOString()
        : null;

    this.db
      .prepare(
        `UPDATE devices SET pinned_module_instance_id = ?, pinned_until = ?, updated_at = ? WHERE id = ?`
      )
      .run(moduleInstanceId, pinnedUntil, now.toISOString(), id);

    return this.getDeviceRowById(id);
  }

  setDeviceQuickSend(
    id: string,
    params: {
      imagePath: string;
      label: string;
      fit: "contain" | "cover";
      preset: DitherPreset;
      durationMinutes?: number | null;
    } | null
  ): DeviceRow | null {
    const existing = this.getDeviceRowById(id);
    if (!existing) return null;
    const now = new Date();
    if (!params) {
      this.db
        .prepare(
          `UPDATE devices SET
            quick_send_path = NULL,
            quick_send_label = NULL,
            quick_send_fit = 'contain',
            quick_send_preset = 'auto',
            quick_send_until = NULL,
            updated_at = ?
           WHERE id = ?`
        )
        .run(now.toISOString(), id);
      return this.getDeviceRowById(id);
    }

    const until =
      params.durationMinutes && params.durationMinutes > 0
        ? new Date(now.getTime() + params.durationMinutes * 60_000).toISOString()
        : null;

    this.db
      .prepare(
        `UPDATE devices SET
          quick_send_path = ?,
          quick_send_label = ?,
          quick_send_fit = ?,
          quick_send_preset = ?,
          quick_send_until = ?,
          updated_at = ?
         WHERE id = ?`
      )
      .run(
        params.imagePath,
        params.label,
        params.fit,
        params.preset,
        until,
        now.toISOString(),
        id
      );

    return this.getDeviceRowById(id);
  }

  recordDeviceTelemetry(params: {
    deviceId: string;
    voltageMv: number | null;
    usbConnected: boolean | null;
    charging: boolean | null;
    rssi: number | null;
    firmwareVersion: string | null;
    displayModel: string | null;
    wakeupReason: string | null;
    orientation: number | null;
    httpStatus: number;
    servedEtag: string | null;
    sleepSecondsSent: number;
    nextExpectedWakeAt: string;
    responseMs: number;
    moduleInstanceId: string | null;
    isSimulated: boolean;
  }): void {
    const now = new Date().toISOString();
    this.db.transaction(() => {
      if (!params.isSimulated) {
        this.db
          .prepare(
            `UPDATE devices SET
              last_seen_at = ?,
              last_wakeup_reason = COALESCE(?, last_wakeup_reason),
              last_voltage_mv = COALESCE(?, last_voltage_mv),
              last_rssi = COALESCE(?, last_rssi),
              last_firmware_version = COALESCE(?, last_firmware_version),
              last_orientation = COALESCE(?, last_orientation),
              last_usb_connected = COALESCE(?, last_usb_connected),
              last_charging = COALESCE(?, last_charging),
              last_sleep_seconds = ?,
              next_expected_wake_at = ?,
              updated_at = ?
             WHERE id = ?`
          )
          .run(
            now,
            params.wakeupReason,
            params.voltageMv,
            params.rssi,
            params.firmwareVersion,
            params.orientation,
            params.usbConnected === null ? null : params.usbConnected ? 1 : 0,
            params.charging === null ? null : params.charging ? 1 : 0,
            params.sleepSecondsSent,
            params.nextExpectedWakeAt,
            now,
            params.deviceId
          );
      }

      this.db
        .prepare(
          `INSERT INTO telemetry_logs (
            device_id, timestamp, voltage_mv, usb_connected, charging, rssi,
            firmware_version, display_model, wakeup_reason, orientation,
            http_status, served_etag, sleep_seconds_sent, response_ms,
            module_instance_id, is_simulated
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          params.deviceId,
          now,
          params.voltageMv,
          params.usbConnected === null ? null : params.usbConnected ? 1 : 0,
          params.charging === null ? null : params.charging ? 1 : 0,
          params.rssi,
          params.firmwareVersion,
          params.displayModel,
          params.wakeupReason,
          params.orientation,
          params.httpStatus,
          params.servedEtag,
          params.sleepSecondsSent,
          params.responseMs,
          params.moduleInstanceId,
          params.isSimulated ? 1 : 0
        );
    })();
  }

  getDeviceHttpPassword(row: DeviceRow): string {
    return this.secrets.decrypt(row.http_auth_password_enc);
  }

  listTelemetry(deviceId: string, limit = 200): TelemetryLogDto[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM telemetry_logs WHERE device_id = ? ORDER BY id DESC LIMIT ?`
      )
      .all(deviceId, limit) as Array<{
      id: number;
      device_id: string;
      timestamp: string;
      voltage_mv: number | null;
      usb_connected: number | null;
      charging: number | null;
      rssi: number | null;
      firmware_version: string | null;
      display_model: string | null;
      wakeup_reason: string | null;
      orientation: number | null;
      http_status: number;
      served_etag: string | null;
      sleep_seconds_sent: number;
      response_ms: number;
      module_instance_id: string | null;
      is_simulated: number;
    }>;

    return rows.map((r) => ({
      id: r.id,
      deviceId: r.device_id,
      timestamp: r.timestamp,
      voltageMv: r.voltage_mv,
      usbConnected: r.usb_connected === null ? null : Boolean(r.usb_connected),
      charging: r.charging === null ? null : Boolean(r.charging),
      rssi: r.rssi,
      firmwareVersion: r.firmware_version,
      displayModel: r.display_model,
      wakeupReason: r.wakeup_reason,
      orientation: r.orientation,
      httpStatus: r.http_status,
      servedEtag: r.served_etag,
      sleepSecondsSent: r.sleep_seconds_sent,
      responseMs: r.response_ms,
      moduleInstanceId: r.module_instance_id,
      isSimulated: Boolean(r.is_simulated),
    }));
  }

  // --- Module Instances ---

  listModuleInstanceRows(): ModuleInstanceRow[] {
    return this.db
      .prepare("SELECT * FROM module_instances ORDER BY created_at ASC")
      .all() as ModuleInstanceRow[];
  }

  getModuleInstanceRow(id: string): ModuleInstanceRow | null {
    return (
      (this.db
        .prepare("SELECT * FROM module_instances WHERE id = ?")
        .get(id) as ModuleInstanceRow | undefined) ?? null
    );
  }

  rowToModuleDto(row: ModuleInstanceRow, maskedConfig?: Record<string, unknown>): ModuleInstanceDto {
    const rawConfig = safeJsonParse<Record<string, unknown>>(row.config_json, {});
    const rawDither = safeJsonParse<Record<string, unknown>>(row.dither_settings_json, {});
    const parsedDither = DitherSettingsSchema.safeParse(rawDither);
    return {
      id: row.id,
      pluginId: row.plugin_id,
      name: row.name,
      config: maskedConfig ?? rawConfig,
      ditherSettings: parsedDither.success
        ? parsedDither.data
        : resolveDitherSettings(),
      enabled: Boolean(row.enabled),
      state: safeJsonParse<Record<string, unknown>>(row.state_json, {}),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  createModuleInstance(
    input: ModuleInstanceCreateInput,
    encryptedConfig: Record<string, unknown>,
    resolvedDither: ReturnType<typeof resolveDitherSettings>
  ): ModuleInstanceRow {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO module_instances (
          id, plugin_id, name, config_json, dither_settings_json, enabled, state_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.pluginId,
        input.name,
        JSON.stringify(encryptedConfig),
        JSON.stringify(resolvedDither),
        input.enabled ? 1 : 0,
        "{}",
        now,
        now
      );
    return this.getModuleInstanceRow(id)!;
  }

  updateModuleInstance(
    id: string,
    input: ModuleInstanceUpdateInput,
    encryptedConfig: Record<string, unknown>,
    resolvedDither: ReturnType<typeof resolveDitherSettings>
  ): ModuleInstanceRow | null {
    const existing = this.getModuleInstanceRow(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE module_instances SET
          name = ?, config_json = ?, dither_settings_json = ?, enabled = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        input.name ?? existing.name,
        JSON.stringify(encryptedConfig),
        JSON.stringify(resolvedDither),
        (input.enabled ?? Boolean(existing.enabled)) ? 1 : 0,
        now,
        id
      );
    return this.getModuleInstanceRow(id);
  }

  updateModuleState(id: string, state: Record<string, unknown>): void {
    const now = new Date().toISOString();
    this.db
      .prepare("UPDATE module_instances SET state_json = ?, updated_at = ? WHERE id = ?")
      .run(JSON.stringify(state), now, id);
  }

  deleteModuleInstance(id: string): boolean {
    let deleted = false;
    this.db.transaction(() => {
      const rules = this.db
        .prepare("SELECT id, device_id, module_instance_id, module_instance_ids_json FROM schedule_rules")
        .all() as Array<{
        id: string;
        device_id: string;
        module_instance_id: string;
        module_instance_ids_json: string;
      }>;

      for (const r of rules) {
        const parsed = safeJsonParse<string[]>(r.module_instance_ids_json, []);
        const currentIds = parsed.length > 0 ? parsed : [r.module_instance_id];
        if (!currentIds.includes(id) && r.module_instance_id !== id) continue;

        const remaining = currentIds.filter((mid) => mid !== id);
        if (remaining.length > 0) {
          this.db
            .prepare(
              `UPDATE schedule_rules
               SET module_instance_id = ?, module_instance_ids_json = ?,
                   rotation_step = 0, rotation_last_served_at = NULL, updated_at = ?
               WHERE id = ?`
            )
            .run(remaining[0], JSON.stringify(remaining), new Date().toISOString(), r.id);
        }
        this.invalidateDeviceRenderCache(r.device_id);
      }

      this.db
        .prepare(
          "UPDATE devices SET pinned_module_instance_id = NULL, pinned_until = NULL, updated_at = ? WHERE pinned_module_instance_id = ?"
        )
        .run(new Date().toISOString(), id);
      this.invalidateRenderCachesUsingModule(id);

      const res = this.db.prepare("DELETE FROM module_instances WHERE id = ?").run(id);
      deleted = res.changes > 0;
    })();
    return deleted;
  }

  // --- Schedule Rules ---

  private hydrateScheduleRules(
    rows: Array<ScheduleRuleRow & { module_name?: string | null; plugin_id?: string | null }>
  ): ScheduleRuleDto[] {
    if (rows.length === 0) return [];
    const modRows = this.db
      .prepare("SELECT id, name, plugin_id FROM module_instances")
      .all() as Array<{ id: string; name: string; plugin_id: string }>;
    const moduleMap = new Map(modRows.map((m) => [m.id, m]));

    return rows.map((r) => {
      const parsedIds = safeJsonParse<string[]>(r.module_instance_ids_json, []);
      const rawIds = parsedIds.length > 0 ? parsedIds : [r.module_instance_id];
      const modules: ScheduleRuleModuleRef[] = [];
      const validIds: string[] = [];

      for (const mid of rawIds) {
        const mod = moduleMap.get(mid);
        if (mod) {
          validIds.push(mid);
          modules.push({ id: mod.id, name: mod.name, pluginId: mod.plugin_id });
        }
      }

      const finalIds = validIds.length > 0 ? validIds : [r.module_instance_id];
      const mode: RotationMode = r.rotation_mode === "shuffle" ? "shuffle" : "sequential";
      return {
        id: r.id,
        deviceId: r.device_id,
        name: r.name,
        moduleInstanceId: finalIds[0]!,
        moduleInstanceIds: finalIds,
        modules,
        moduleName: modules[0]?.name ?? r.module_name ?? undefined,
        pluginId: modules[0]?.pluginId ?? r.plugin_id ?? undefined,
        rotationMode: mode,
        rotationStep: Number.isFinite(r.rotation_step) ? Math.max(0, r.rotation_step) : 0,
        rotationLastServedAt: r.rotation_last_served_at ?? null,
        priority: r.priority,
        enabled: Boolean(r.enabled),
        daysOfWeek: safeJsonParse<number[]>(r.days_of_week_json, [0, 1, 2, 3, 4, 5, 6]),
        startTime: r.start_time,
        endTime: r.end_time,
        intervalSeconds: r.interval_seconds,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    });
  }

  listScheduleRulesForDevice(deviceId: string): ScheduleRuleDto[] {
    const rows = this.db
      .prepare(
        `SELECT r.*, m.name as module_name, m.plugin_id as plugin_id
         FROM schedule_rules r
         LEFT JOIN module_instances m ON m.id = r.module_instance_id
         WHERE r.device_id = ?
         ORDER BY r.priority DESC, r.created_at ASC`
      )
      .all(deviceId) as Array<
      ScheduleRuleRow & { module_name: string | null; plugin_id: string | null }
    >;

    return this.hydrateScheduleRules(rows);
  }

  getScheduleRule(id: string): ScheduleRuleDto | null {
    const r = this.db
      .prepare(
        `SELECT r.*, m.name as module_name, m.plugin_id as plugin_id
         FROM schedule_rules r
         LEFT JOIN module_instances m ON m.id = r.module_instance_id
         WHERE r.id = ?`
      )
      .get(id) as
      | (ScheduleRuleRow & { module_name: string | null; plugin_id: string | null })
      | undefined;

    if (!r) return null;
    return this.hydrateScheduleRules([r])[0] ?? null;
  }

  createScheduleRule(input: ScheduleRuleCreateInput): ScheduleRuleDto {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const ids =
      input.moduleInstanceIds && input.moduleInstanceIds.length > 0
        ? input.moduleInstanceIds
        : [input.moduleInstanceId!];
    this.db
      .prepare(
        `INSERT INTO schedule_rules (
          id, device_id, name, module_instance_id, module_instance_ids_json,
          rotation_mode, rotation_step, rotation_last_served_at,
          priority, enabled, days_of_week_json, start_time, end_time, interval_seconds, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.deviceId,
        input.name,
        ids[0],
        JSON.stringify(ids),
        input.rotationMode ?? "sequential",
        0,
        null,
        input.priority,
        input.enabled ? 1 : 0,
        JSON.stringify(input.daysOfWeek),
        input.startTime,
        input.endTime,
        input.intervalSeconds,
        now,
        now
      );
    return this.getScheduleRule(id)!;
  }

  updateScheduleRule(id: string, input: ScheduleRuleUpdateInput): ScheduleRuleDto | null {
    const existing = this.getScheduleRule(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const requestedIds =
      input.moduleInstanceIds && input.moduleInstanceIds.length > 0
        ? input.moduleInstanceIds
        : input.moduleInstanceId
          ? [input.moduleInstanceId]
          : null;
    const nextIds = requestedIds ?? existing.moduleInstanceIds;
    const nextRotationMode = input.rotationMode ?? existing.rotationMode;
    const playlistChanged =
      requestedIds !== null &&
      JSON.stringify(requestedIds) !== JSON.stringify(existing.moduleInstanceIds);
    const modeChanged =
      input.rotationMode !== undefined && input.rotationMode !== existing.rotationMode;

    const nextRotationStep =
      input.rotationStep !== undefined
        ? input.rotationStep
        : playlistChanged || modeChanged
          ? 0
          : existing.rotationStep;
    const nextLastServedAt =
      input.rotationStep !== undefined || playlistChanged || modeChanged
        ? null
        : existing.rotationLastServedAt;

    this.db
      .prepare(
        `UPDATE schedule_rules SET
          name = ?, module_instance_id = ?, module_instance_ids_json = ?,
          rotation_mode = ?, rotation_step = ?, rotation_last_served_at = ?,
          priority = ?, enabled = ?,
          days_of_week_json = ?, start_time = ?, end_time = ?, interval_seconds = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        input.name ?? existing.name,
        nextIds[0],
        JSON.stringify(nextIds),
        nextRotationMode,
        nextRotationStep,
        nextLastServedAt,
        input.priority ?? existing.priority,
        (input.enabled ?? existing.enabled) ? 1 : 0,
        JSON.stringify(input.daysOfWeek ?? existing.daysOfWeek),
        input.startTime ?? existing.startTime,
        input.endTime ?? existing.endTime,
        input.intervalSeconds ?? existing.intervalSeconds,
        now,
        id
      );
    return this.getScheduleRule(id);
  }

  advanceScheduleRuleRotation(ruleId: string): ScheduleRuleDto | null {
    const existing = this.getScheduleRule(ruleId);
    if (!existing) return null;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE schedule_rules
         SET rotation_step = rotation_step + 1, rotation_last_served_at = NULL, updated_at = ?
         WHERE id = ?`
      )
      .run(now, ruleId);
    return this.getScheduleRule(ruleId);
  }

  markScheduleRuleServed(ruleId: string, servedAtIso: string): void {
    this.db
      .prepare(`UPDATE schedule_rules SET rotation_last_served_at = ? WHERE id = ?`)
      .run(servedAtIso, ruleId);
  }

  deleteScheduleRule(id: string): boolean {
    const res = this.db.prepare("DELETE FROM schedule_rules WHERE id = ?").run(id);
    return res.changes > 0;
  }

  // --- Render Cache ---

  getRenderCache(deviceId: string): RenderCacheRow | null {
    return (
      (this.db
        .prepare("SELECT * FROM render_cache WHERE device_id = ?")
        .get(deviceId) as RenderCacheRow | undefined) ?? null
    );
  }

  upsertRenderCache(row: RenderCacheRow): void {
    this.db
      .prepare(
        `INSERT INTO render_cache (
          device_id, module_instance_id, logical_width, logical_height,
          physical_width, physical_height, orientation, etag,
          bmp_path, preview_sim_path, preview_orig_path,
          rendered_at, render_duration_ms, meta_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(device_id) DO UPDATE SET
          module_instance_id = excluded.module_instance_id,
          logical_width = excluded.logical_width,
          logical_height = excluded.logical_height,
          physical_width = excluded.physical_width,
          physical_height = excluded.physical_height,
          orientation = excluded.orientation,
          etag = excluded.etag,
          bmp_path = excluded.bmp_path,
          preview_sim_path = excluded.preview_sim_path,
          preview_orig_path = excluded.preview_orig_path,
          rendered_at = excluded.rendered_at,
          render_duration_ms = excluded.render_duration_ms,
          meta_json = excluded.meta_json`
      )
      .run(
        row.device_id,
        row.module_instance_id,
        row.logical_width,
        row.logical_height,
        row.physical_width,
        row.physical_height,
        row.orientation,
        row.etag,
        row.bmp_path,
        row.preview_sim_path,
        row.preview_orig_path,
        row.rendered_at,
        row.render_duration_ms,
        row.meta_json
      );
  }

  invalidateDeviceRenderCache(deviceId: string): void {
    this.db.prepare("DELETE FROM render_cache WHERE device_id = ?").run(deviceId);
  }

  invalidateRenderCachesUsingModule(moduleInstanceId: string): void {
    this.db
      .prepare("DELETE FROM render_cache WHERE module_instance_id = ?")
      .run(moduleInstanceId);
  }

  invalidateAllRenderCaches(): void {
    this.db.prepare("DELETE FROM render_cache").run();
  }

  // --- App Settings ---

  getLanguage(): AppLanguage {
    const row = this.db
      .prepare("SELECT value FROM app_settings WHERE key = 'language'")
      .get() as { value: string } | undefined;
    const parsed = AppLanguageSchema.safeParse(row?.value);
    return parsed.success ? parsed.data : "de";
  }

  setLanguage(lang: AppLanguage): AppLanguage {
    const valid = AppLanguageSchema.parse(lang);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at) VALUES ('language', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .run(valid, now);
    return valid;
  }

  // --- System Logs (7-day rolling retention) ---

  addSystemLog(params: {
    level: SystemLogLevel;
    category: SystemLogCategory;
    message: string;
    deviceId?: string | null;
    details?: Record<string, unknown> | null;
    timestamp?: string;
  }): void {
    if (!this.db.open) return;
    const ts = params.timestamp ?? new Date().toISOString();
    const detailsJson = params.details ? JSON.stringify(params.details) : null;
    this.db
      .prepare(
        `INSERT INTO system_logs (timestamp, level, category, device_id, message, details_json)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        ts,
        params.level,
        params.category,
        params.deviceId ?? null,
        params.message,
        detailsJson
      );
  }

  pruneSystemLogsOlderThanDays(days = 7): number {
    const cutoffIso = new Date(Date.now() - days * 86_400_000).toISOString();
    const res = this.db
      .prepare("DELETE FROM system_logs WHERE timestamp < ?")
      .run(cutoffIso);
    return res.changes;
  }

  querySystemLogs(params?: {
    level?: string;
    category?: string;
    search?: string;
    limit?: number;
  }): SystemLogsResponseDto {
    const retentionDays = 7;
    this.pruneSystemLogsOlderThanDays(retentionDays);

    const countRows = this.db
      .prepare("SELECT level, COUNT(*) as cnt FROM system_logs GROUP BY level")
      .all() as Array<{ level: string; cnt: number }>;

    const counts = { total: 0, info: 0, warn: 0, error: 0 };
    for (const r of countRows) {
      if (r.level === "info") counts.info = r.cnt;
      else if (r.level === "warn") counts.warn = r.cnt;
      else if (r.level === "error") counts.error = r.cnt;
      counts.total += r.cnt;
    }

    const where: string[] = [];
    const args: unknown[] = [];

    const levelFilter = params?.level?.trim().toLowerCase();
    if (levelFilter === "issues") {
      where.push("level IN ('warn', 'error')");
    } else if (levelFilter === "info" || levelFilter === "warn" || levelFilter === "error") {
      where.push("level = ?");
      args.push(levelFilter);
    }

    const categoryFilter = params?.category?.trim().toLowerCase();
    if (categoryFilter && categoryFilter !== "all") {
      where.push("category = ?");
      args.push(categoryFilter);
    }

    const search = params?.search?.trim();
    if (search) {
      where.push("(LOWER(message) LIKE ? OR LOWER(COALESCE(details_json, '')) LIKE ?)");
      const pattern = `%${search.toLowerCase()}%`;
      args.push(pattern, pattern);
    }

    const rawLimit = params?.limit ?? 250;
    const limit = Math.max(1, Math.min(500, Math.floor(rawLimit)));
    const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

    const rows = this.db
      .prepare(
        `SELECT * FROM system_logs ${whereClause} ORDER BY timestamp DESC, id DESC LIMIT ?`
      )
      .all(...args, limit) as Array<{
      id: number;
      timestamp: string;
      level: SystemLogLevel;
      category: SystemLogCategory;
      device_id: string | null;
      message: string;
      details_json: string | null;
    }>;

    const entries: SystemLogEntryDto[] = rows.map((r) => ({
      id: r.id,
      timestamp: r.timestamp,
      level: r.level,
      category: r.category,
      deviceId: r.device_id,
      message: r.message,
      details: r.details_json ? safeJsonParse<Record<string, unknown> | null>(r.details_json, null) : null,
    }));

    return {
      entries,
      counts,
      retentionDays,
    };
  }
}

export function safeJsonParse<T>(json: string, fallback: T): T {
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}
