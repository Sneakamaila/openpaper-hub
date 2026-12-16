import type {
  DeviceCreateInput,
  DeviceDto,
  DeviceTimelineDto,
  DeviceUpdateInput,
  DitherSettings,
  DisplayModel,
  ModuleInstanceCreateInput,
  ModuleInstanceDto,
  ModuleInstanceUpdateInput,
  OrientationMode,
  ScheduleRuleCreateInput,
  ScheduleRuleDto,
  ScheduleRuleUpdateInput,
  SimulateWakeupInput,
  SimulateWakeupResult,
  SystemInfoDto,
  TelemetryLogDto,
} from "@openpaper/shared";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { error?: unknown };
      if (typeof body.error === "string") msg = body.error;
      else if (body.error) msg = JSON.stringify(body.error);
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export interface ModulePreviewResult {
  simPngBase64: string;
  origPngBase64: string;
  logicalWidth: number;
  logicalHeight: number;
  durationMs: number;
  meta: Record<string, unknown>;
}

export const api = {
  getSystemInfo: () => request<SystemInfoDto>("/api/system/info"),
  getMediaDirs: () =>
    request<{ mediaDir: string; exists: boolean; folders: string[] }>(
      "/api/system/media-dirs"
    ),

  listDevices: () => request<DeviceDto[]>("/api/devices"),
  getDevice: (id: string) => request<DeviceDto>(`/api/devices/${id}`),
  createDevice: (input: DeviceCreateInput) =>
    request<DeviceDto>("/api/devices", { method: "POST", body: JSON.stringify(input) }),
  updateDevice: (id: string, input: DeviceUpdateInput) =>
    request<DeviceDto>(`/api/devices/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  deleteDevice: (id: string) =>
    request<{ deleted: boolean }>(`/api/devices/${id}`, { method: "DELETE" }),
  renderDevice: (id: string) =>
    request<DeviceDto>(`/api/devices/${id}/render`, { method: "POST" }),
  pinDeviceModule: (id: string, moduleInstanceId: string | null, durationMinutes?: number) =>
    request<DeviceDto>(`/api/devices/${id}/pin`, {
      method: "POST",
      body: JSON.stringify({ moduleInstanceId, durationMinutes }),
    }),
  getDeviceTelemetry: (id: string) =>
    request<TelemetryLogDto[]>(`/api/devices/${id}/telemetry`),
  getDeviceTimeline: (id: string) =>
    request<DeviceTimelineDto>(`/api/devices/${id}/timeline`),
  simulateWakeup: (id: string, input: SimulateWakeupInput) =>
    request<SimulateWakeupResult>(`/api/devices/${id}/simulate-wakeup`, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  listModules: () => request<ModuleInstanceDto[]>("/api/modules"),
  createModule: (input: ModuleInstanceCreateInput) =>
    request<ModuleInstanceDto>("/api/modules", { method: "POST", body: JSON.stringify(input) }),
  updateModule: (id: string, input: ModuleInstanceUpdateInput) =>
    request<ModuleInstanceDto>(`/api/modules/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteModule: (id: string) =>
    request<{ deleted: boolean }>(`/api/modules/${id}`, { method: "DELETE" }),
  syncModule: (id: string) =>
    request<{ syncedCount: number; message: string }>(`/api/modules/${id}/sync`, {
      method: "POST",
    }),
  previewModule: (input: {
    pluginId: string;
    instanceId?: string;
    instanceName?: string;
    config?: Record<string, unknown>;
    ditherSettings?: Partial<DitherSettings>;
    model?: DisplayModel;
    orientationMode?: OrientationMode;
  }) =>
    request<ModulePreviewResult>("/api/modules/preview", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  listSchedules: (deviceId: string) =>
    request<ScheduleRuleDto[]>(`/api/devices/${deviceId}/schedules`),
  createSchedule: (input: ScheduleRuleCreateInput) =>
    request<ScheduleRuleDto>("/api/schedules", { method: "POST", body: JSON.stringify(input) }),
  updateSchedule: (id: string, input: ScheduleRuleUpdateInput) =>
    request<ScheduleRuleDto>(`/api/schedules/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteSchedule: (id: string) =>
    request<{ deleted: boolean }>(`/api/schedules/${id}`, { method: "DELETE" }),
};

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "Noch nie";
  const diffSec = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat("de-DE", { numeric: "auto" });
  if (abs < 60) return rtf.format(diffSec, "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  return rtf.format(Math.round(diffSec / 86400), "day");
}

export function formatDurationSeconds(sec: number): string {
  if (sec < 60) return `${sec} s`;
  if (sec < 3600) return `${Math.round(sec / 60)} Min.`;
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return m > 0 ? `${h} Std. ${m} Min.` : `${h} Std.`;
}
