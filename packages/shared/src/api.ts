import { z } from "zod";
import { BatteryChemistrySchema, type BatteryEstimate } from "./battery.js";
import type { ChangelogEntry } from "./changelog.js";
import {
  AppLanguageSchema,
  DisplayModelSchema,
  FrameColorIdSchema,
  LandscapeRotationSchema,
  OrientationModeSchema,
  type AppLanguage,
  type FrameColorId,
} from "./displays.js";
import type { PluginManifest } from "./plugin.js";
import { DitherPresetSchema, DitherSettingsSchema, type DitherPreset, type DitherSettings } from "./spectra6.js";

export const ButtonWakeupActionSchema = z.enum(["rotate-next", "rerender", "keep"]);
export type ButtonWakeupAction = z.infer<typeof ButtonWakeupActionSchema>;

export const DeviceCreateSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(24)
    .regex(/^[a-z0-9-]+$/i, "Only letters, numbers, and hyphens allowed"),
  name: z.string().min(1).max(64),
  model: DisplayModelSchema.default("epd13"),
  frameColor: FrameColorIdSchema.default("natural-ash"),
  orientationMode: OrientationModeSchema.default("portrait"),
  landscapeRotation: LandscapeRotationSchema.default(90),
  batteryChemistry: BatteryChemistrySchema.default("nimh"),
  ecoModeEnabled: z.boolean().default(true),
  ecoVoltageMv: z.number().int().min(4050).max(5600).default(4550),
  ecoMultiplier: z.number().min(1).max(10).default(2.0),
  quietHoursEnabled: z.boolean().default(true),
  quietStart: z.string().regex(/^\d{2}:\d{2}$/).default("22:30"),
  quietEnd: z.string().regex(/^\d{2}:\d{2}$/).default("06:45"),
  defaultIntervalSec: z.number().int().min(60).max(2592000).default(3600),
  motionWakeup: z.boolean().default(false),
  autoRotation: z.boolean().default(true),
  buttonWakeupAction: ButtonWakeupActionSchema.default("rotate-next"),
  httpAuthUser: z.string().max(64).default(""),
  httpAuthPassword: z.string().max(64).optional(),
});
export type DeviceCreateInput = z.infer<typeof DeviceCreateSchema>;

export const DeviceUpdateSchema = DeviceCreateSchema.partial();
export type DeviceUpdateInput = z.infer<typeof DeviceUpdateSchema>;

export interface DeviceRenderInfo {
  etag: string | null;
  renderedAt: string | null;
  renderDurationMs: number | null;
  logicalWidth: number | null;
  logicalHeight: number | null;
  orientation: "portrait" | "landscape" | null;
  moduleInstanceId: string | null;
  meta: Record<string, unknown> | null;
}

export const RotationModeSchema = z.enum(["sequential", "shuffle"]);
export type RotationMode = z.infer<typeof RotationModeSchema>;

export interface DeviceActiveRotationDto {
  ruleId: string;
  ruleName: string;
  mode: RotationMode;
  currentIndex: number;
  totalModules: number;
  nextModuleInstanceId: string;
  nextModuleName: string;
}

export interface DeviceQuickSendDto {
  active: boolean;
  label: string;
  fit: "contain" | "cover";
  preset: DitherPreset;
  until: string | null;
}

export const QuickSendSchema = z.object({
  imageDataBase64: z.string().min(32),
  label: z.string().max(80).default(""),
  fit: z.enum(["contain", "cover"]).default("contain"),
  durationMinutes: z.number().int().min(5).max(43200).nullable().optional(),
  ditherPreset: DitherPresetSchema.default("auto"),
});
export type QuickSendInput = z.infer<typeof QuickSendSchema>;

export interface DeviceDto {
  id: string;
  slug: string;
  name: string;
  model: "epd13" | "epd7";
  frameColor: FrameColorId;
  orientationMode: "portrait" | "landscape" | "auto";
  landscapeRotation: 90 | 270;
  batteryChemistry: "nimh" | "alkaline";
  ecoModeEnabled: boolean;
  ecoVoltageMv: number;
  ecoMultiplier: number;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  defaultIntervalSec: number;
  motionWakeup: boolean;
  autoRotation: boolean;
  buttonWakeupAction: ButtonWakeupAction;
  quickSend: DeviceQuickSendDto | null;
  httpAuthUser: string;
  hasHttpAuthPassword: boolean;
  pinnedModuleInstanceId: string | null;
  pinnedUntil: string | null;
  lastSeenAt: string | null;
  lastWakeupReason: string | null;
  lastVoltageMv: number | null;
  lastRssi: number | null;
  lastFirmwareVersion: string | null;
  lastOrientation: number | null;
  lastUsbConnected: boolean | null;
  lastCharging: boolean | null;
  lastSleepSeconds: number | null;
  nextExpectedWakeAt: string | null;
  createdAt: string;
  updatedAt: string;
  battery: BatteryEstimate;
  dailyWakeups: number;
  activeModuleName: string | null;
  activeModuleInstanceId: string | null;
  activeRotation: DeviceActiveRotationDto | null;
  renderCache: DeviceRenderInfo | null;
}

export interface TelemetryLogDto {
  id: number;
  deviceId: string;
  timestamp: string;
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
  responseMs: number;
  moduleInstanceId: string | null;
  isSimulated: boolean;
}

export const ModuleInstanceCreateSchema = z.object({
  pluginId: z.string().min(1),
  name: z.string().min(1).max(80),
  config: z.record(z.unknown()).default({}),
  ditherSettings: DitherSettingsSchema.partial().optional(),
  enabled: z.boolean().default(true),
});
export type ModuleInstanceCreateInput = z.infer<typeof ModuleInstanceCreateSchema>;

export const ModuleInstanceUpdateSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  config: z.record(z.unknown()).optional(),
  ditherSettings: DitherSettingsSchema.partial().optional(),
  enabled: z.boolean().optional(),
});
export type ModuleInstanceUpdateInput = z.infer<typeof ModuleInstanceUpdateSchema>;

export interface ModuleInstanceDto {
  id: string;
  pluginId: string;
  name: string;
  config: Record<string, unknown>;
  ditherSettings: DitherSettings;
  enabled: boolean;
  state: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleRuleModuleRef {
  id: string;
  name: string;
  pluginId: string;
}

const ScheduleRuleBaseSchema = z.object({
  deviceId: z.string().min(1),
  name: z.string().min(1).max(80),
  moduleInstanceId: z.string().min(1).optional(),
  moduleInstanceIds: z.array(z.string().min(1)).min(1).max(32).optional(),
  rotationMode: RotationModeSchema.default("sequential"),
  priority: z.number().int().min(0).max(1000).default(10),
  enabled: z.boolean().default(true),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).default([0, 1, 2, 3, 4, 5, 6]),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).default("00:00"),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).default("24:00"),
  intervalSeconds: z.number().int().min(60).max(86400).default(3600),
});

export const ScheduleRuleCreateSchema = ScheduleRuleBaseSchema.refine(
  (d) => Boolean(d.moduleInstanceId) || Boolean(d.moduleInstanceIds && d.moduleInstanceIds.length > 0),
  { message: "At least one moduleInstanceId is required" }
);
export type ScheduleRuleCreateInput = z.infer<typeof ScheduleRuleCreateSchema>;

export const ScheduleRuleUpdateSchema = ScheduleRuleBaseSchema.partial()
  .omit({ deviceId: true })
  .extend({
    rotationStep: z.number().int().min(0).optional(),
  });
export type ScheduleRuleUpdateInput = z.infer<typeof ScheduleRuleUpdateSchema>;

export interface ScheduleRuleDto {
  id: string;
  deviceId: string;
  name: string;
  moduleInstanceId: string;
  moduleInstanceIds: string[];
  modules?: ScheduleRuleModuleRef[];
  moduleName?: string;
  pluginId?: string;
  rotationMode: RotationMode;
  rotationStep: number;
  rotationLastServedAt: string | null;
  priority: number;
  enabled: boolean;
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
  intervalSeconds: number;
  createdAt: string;
  updatedAt: string;
}

export interface TimelineWakeupPoint {
  timestamp: string;
  minuteOfDay: number;
  ruleName: string;
  moduleInstanceId: string;
  moduleName?: string;
  sleepSecondsAfter: number;
  inEcoMode: boolean;
}

export interface TimelineSegment {
  startMinute: number;
  endMinute: number;
  type: "rule" | "quiet" | "idle";
  label: string;
  moduleInstanceId?: string;
  moduleName?: string;
  ruleName?: string;
  priority?: number;
}

export interface DeviceTimelineDto {
  date: string;
  timezone: string;
  dailyWakeups: number;
  ecoActive: boolean;
  segments: TimelineSegment[];
  wakeups: TimelineWakeupPoint[];
}

export interface SimulateWakeupInput {
  voltageMv?: number;
  wakeupReason?: "timer" | "button" | "motion" | "reset";
  rssi?: number;
  orientation?: number;
  firmwareVersion?: string;
  ifNoneMatch?: string;
}

export interface SimulateWakeupResult {
  httpStatus: number;
  headers: Record<string, string>;
  bodyBytes: number;
  responseMs: number;
  etag: string | null;
  sleepSeconds: number;
  nextWakeAt: string;
  moduleName: string | null;
}

export const SystemLogLevelSchema = z.enum(["info", "warn", "error"]);
export type SystemLogLevel = z.infer<typeof SystemLogLevelSchema>;

export const SystemLogCategorySchema = z.enum([
  "system",
  "gateway",
  "render",
  "worker",
  "device",
  "module",
  "schedule",
]);
export type SystemLogCategory = z.infer<typeof SystemLogCategorySchema>;

export interface SystemLogEntryDto {
  id: number;
  timestamp: string;
  level: SystemLogLevel;
  category: SystemLogCategory;
  deviceId: string | null;
  message: string;
  details: Record<string, unknown> | null;
}

export interface SystemLogsResponseDto {
  entries: SystemLogEntryDto[];
  counts: {
    total: number;
    info: number;
    warn: number;
    error: number;
  };
  retentionDays: number;
}

export const SystemSettingsUpdateSchema = z.object({
  language: AppLanguageSchema,
});
export type SystemSettingsUpdateInput = z.infer<typeof SystemSettingsUpdateSchema>;

export interface SystemInfoDto {
  version: string;
  language: AppLanguage;
  timezone: string;
  port: number;
  publicBaseUrl: string;
  configDir: string;
  mediaDir: string;
  chromeAvailable: boolean;
  chromePath: string | null;
  uptimeSeconds: number;
  plugins: PluginManifest[];
  changelog: ChangelogEntry[];
}
