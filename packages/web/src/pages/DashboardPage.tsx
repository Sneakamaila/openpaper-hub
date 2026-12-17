import React, { useEffect, useState } from "react";
import {
  Battery,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  Plus,
  RefreshCw,
  Repeat,
  Send,
  Settings2,
  SkipForward,
  Sparkles,
  Wifi,
  X,
  Zap,
} from "lucide-react";
import {
  BATTERY_CUTOFF_MV,
  resolveFrameColorForModel,
  type DeviceDto,
  type DeviceTimelineDto,
  type FrameColorId,
  type SystemInfoDto,
} from "@openpaper/shared";
import { api, formatDurationSeconds, formatRelativeTime } from "../api";
import { FrameColorPicker } from "../components/FrameColorPicker";
import { FrameMockup } from "../components/FrameMockup";
import { Modal } from "../components/Modal";
import { QuickSendModal } from "../components/QuickSendModal";
import {
  EndpointRow,
  formatVoltageVolts,
  formatWakeupReason,
} from "../components/ui";
import { WakeupTimeline } from "../components/WakeupTimeline";
import { useI18n } from "../i18n";

interface DashboardPageProps {
  devices: DeviceDto[];
  hasModules: boolean;
  systemInfo: SystemInfoDto | null;
  onRefresh: () => Promise<void>;
  onOpenDevice: (deviceId: string) => void;
  onOpenModules: () => void;
  onOpenSchedules: () => void;
}

function getWifiBars(rssi: number | null): number {
  if (rssi === null) return 0;
  if (rssi >= -55) return 4;
  if (rssi >= -67) return 3;
  if (rssi >= -78) return 2;
  return 1;
}

const WifiSignalMeter: React.FC<{ rssi: number | null }> = ({ rssi }) => {
  const activeBars = getWifiBars(rssi);
  return (
    <span className="inline-flex items-end gap-[2px]" aria-hidden="true">
      {[1, 2, 3, 4].map((bar) => (
        <span
          key={bar}
          style={{ height: `${bar * 3 + 3}px` }}
          className={`w-[3px] rounded-xs ${
            bar <= activeBars
              ? "bg-emerald-500 dark:bg-emerald-400"
              : "bg-stone-300 dark:bg-white/15"
          }`}
        />
      ))}
    </span>
  );
};

export const DashboardPage: React.FC<DashboardPageProps> = ({
  devices,
  hasModules,
  systemInfo,
  onRefresh,
  onOpenDevice,
  onOpenModules,
  onOpenSchedules,
}) => {
  const { lang, tr } = useI18n();
  const [renderingId, setRenderingId] = useState<string | null>(null);
  const [rotatingId, setRotatingId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<"sim" | "orig">("sim");
  const [heroTimeline, setHeroTimeline] = useState<DeviceTimelineDto | null>(null);
  const [switchingChem, setSwitchingChem] = useState(false);
  const [quickSendDevice, setQuickSendDevice] = useState<DeviceDto | null>(null);
  const [clearingQuickSendId, setClearingQuickSendId] = useState<string | null>(null);

  const singleHeroDevice = devices.length === 1 ? devices[0]! : null;
  const [endpointsOpen, setEndpointsOpen] = useState<boolean>(
    () => !(singleHeroDevice && singleHeroDevice.lastSeenAt !== null)
  );

  // Add frame modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newModel, setNewModel] = useState<"epd13" | "epd7">("epd13");
  const [newFrameColor, setNewFrameColor] = useState<FrameColorId>("natural-ash");
  const [newOrient, setNewOrient] = useState<"portrait" | "landscape" | "auto">("landscape");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    if (!singleHeroDevice) {
      setHeroTimeline(null);
      return;
    }
    void api
      .getDeviceTimeline(singleHeroDevice.id)
      .then(setHeroTimeline)
      .catch(() => undefined);
  }, [
    singleHeroDevice?.id,
    singleHeroDevice?.lastSeenAt,
    singleHeroDevice?.quietStart,
    singleHeroDevice?.quietEnd,
    singleHeroDevice?.dailyWakeups,
  ]);

  useEffect(() => {
    if (!singleHeroDevice) return;
    setEndpointsOpen(singleHeroDevice.lastSeenAt === null);
  }, [singleHeroDevice?.id, singleHeroDevice?.lastSeenAt !== null]);

  const baseUrl =
    systemInfo?.publicBaseUrl && !systemInfo.publicBaseUrl.includes("localhost")
      ? systemInfo.publicBaseUrl
      : window.location.origin;

  const handleForceRender = async (id: string) => {
    setRenderingId(id);
    try {
      await api.renderDevice(id);
      await onRefresh();
    } finally {
      setRenderingId(null);
    }
  };

  const handleRotateNext = async (id: string) => {
    setRotatingId(id);
    try {
      await api.rotateNextDevice(id);
      await onRefresh();
    } finally {
      setRotatingId(null);
    }
  };

  const handleSwitchAlkaline = async (dev: DeviceDto) => {
    setSwitchingChem(true);
    try {
      await api.updateDevice(dev.id, { batteryChemistry: "alkaline" });
      await onRefresh();
    } finally {
      setSwitchingChem(false);
    }
  };

  const handleClearQuickSend = async (id: string) => {
    setClearingQuickSendId(id);
    try {
      await api.clearQuickSendDevice(id);
      await onRefresh();
    } finally {
      setClearingQuickSendId(null);
    }
  };

  const handleModelChange = (model: "epd13" | "epd7") => {
    setNewModel(model);
    setNewFrameColor((prev) => resolveFrameColorForModel(model, prev));
  };

  const handleCreateDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);
    try {
      await api.createDevice({
        name: newName.trim(),
        slug: newSlug.trim().toLowerCase(),
        model: newModel,
        frameColor: resolveFrameColorForModel(newModel, newFrameColor),
        orientationMode: newOrient,
        landscapeRotation: 90,
        batteryChemistry: "nimh",
        ecoModeEnabled: true,
        ecoVoltageMv: 4550,
        ecoMultiplier: 2,
        quietHoursEnabled: true,
        quietStart: "22:30",
        quietEnd: "06:45",
        defaultIntervalSec: 3600,
        motionWakeup: false,
        autoRotation: true,
        buttonWakeupAction: "rotate-next",
        httpAuthUser: "",
      });
      setShowAddModal(false);
      setNewName("");
      setNewSlug("");
      setNewFrameColor("natural-ash");
      await onRefresh();
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : tr("Fehler beim Anlegen", "Failed to add frame")
      );
    } finally {
      setCreating(false);
    }
  };

  const renderBatteryCard = (dev: DeviceDto) => {
    const pct = dev.battery.percent;
    const isHighAlkalineHint =
      dev.lastVoltageMv !== null &&
      dev.lastVoltageMv >= 5650 &&
      dev.batteryChemistry === "nimh";

    const barColor =
      dev.battery.health === "critical" || dev.battery.health === "cutoff"
        ? "bg-red-500"
        : dev.battery.health === "low"
          ? "bg-amber-500"
          : "bg-emerald-500";

    const dayUnit = tr("T.", "d");

    return (
      <div className="studio-subcard min-w-0 space-y-2 p-3.5">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
          <span className="truncate">
            {tr("Batterie", "Battery")} · {dev.batteryChemistry === "alkaline" ? "Alkaline" : "NiMH"}
          </span>
          <Battery className="h-3.5 w-3.5 shrink-0" />
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="font-mono text-lg font-bold tabular-nums text-stone-900 dark:text-white">
            {dev.battery.voltageMv !== null
              ? formatVoltageVolts(dev.battery.voltageMv, lang)
              : "—"}
          </span>
          {pct !== null && (
            <span className="font-mono text-xs font-semibold tabular-nums text-stone-600 dark:text-zinc-300">
              {pct}%
              {dev.battery.estimatedDaysRemaining !== null
                ? ` · ~${dev.battery.estimatedDaysRemaining} ${dayUnit}`
                : ""}
            </span>
          )}
        </div>

        {pct !== null && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-white/10">
            <div
              style={{ width: `${Math.max(4, pct)}%` }}
              className={`h-full rounded-full transition-all ${barColor}`}
            />
          </div>
        )}

        {dev.battery.health === "cutoff" && dev.lastVoltageMv !== null && (
          <div className="rounded-lg bg-red-500/15 px-2 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300">
            ≤ {(BATTERY_CUTOFF_MV / 1000).toFixed(1)} V{" "}
            {tr("Abschaltgrenze — Batterien wechseln!", "cutoff — replace batteries!")}
          </div>
        )}

        {isHighAlkalineHint && (
          <button
            type="button"
            disabled={switchingChem}
            onClick={() => void handleSwitchAlkaline(dev)}
            className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-500/25 dark:text-amber-300"
          >
            <Zap className="h-3 w-3 shrink-0" />
            {formatVoltageVolts(dev.lastVoltageMv!, lang)}{" "}
            {tr("erkannt → Auf Alkaline umstellen", "detected → Switch to Alkaline")}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-white">
            {tr("Deine OpenPaper Rahmen", "Your OpenPaper Frames")}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="studio-btn-primary shrink-0"
        >
          <Plus className="h-4 w-4" />
          {tr("Rahmen hinzufügen", "Add Frame")}
        </button>
      </div>

      {/* SINGLE-FRAME FLAGSHIP HERO STUDIO */}
      {singleHeroDevice ? (
        (() => {
          const dev = singleHeroDevice;
          const imgUrl = `${baseUrl}/d/${dev.slug}/i.bmp`;
          const settingsUrl = `${baseUrl}/d/${dev.slug}/s.json`;
          const hasFutureWake =
            dev.nextExpectedWakeAt !== null &&
            new Date(dev.nextExpectedWakeAt).getTime() > Date.now();
          const hasActiveScreen = Boolean(dev.activeModuleInstanceId);

          return (
            <div className="studio-card overflow-hidden">
              <div className="grid lg:grid-cols-12">
                {/* Left: Gallery Spotlight Stage */}
                <div className="gallery-stage flex flex-col items-center justify-between gap-5 border-b border-stone-200/80 p-5 sm:p-8 lg:col-span-5 lg:border-b-0 lg:border-r dark:border-white/[0.08]">
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-900/5 px-2.5 py-1 text-[11px] font-semibold text-stone-700 dark:bg-white/[0.07] dark:text-zinc-300">
                      <Clock
                        className={`h-3 w-3 shrink-0 ${
                          dev.lastSeenAt
                            ? "text-stone-500 dark:text-zinc-400"
                            : "text-amber-600 dark:text-amber-400"
                        }`}
                      />
                      {dev.lastSeenAt
                        ? `${tr("Letzter Abruf", "Last check-in")} · ${formatRelativeTime(dev.lastSeenAt, lang)}`
                        : tr("Wartet auf ersten Abruf", "Waiting for first check-in")}
                    </span>

                    {dev.renderCache && (
                      <div className="inline-flex shrink-0 rounded-lg border border-stone-300/80 bg-white/80 p-0.5 text-[11px] dark:border-white/10 dark:bg-white/[0.05]">
                        <button
                          type="button"
                          onClick={() => setPreviewMode("sim")}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold transition ${
                            previewMode === "sim"
                              ? "bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                              : "text-stone-600 dark:text-zinc-400"
                          }`}
                        >
                          <Sparkles className="h-3 w-3" />
                          E-Ink
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewMode("orig")}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold transition ${
                            previewMode === "orig"
                              ? "bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                              : "text-stone-600 dark:text-zinc-400"
                          }`}
                        >
                          <Eye className="h-3 w-3" />
                          Original
                        </button>
                      </div>
                    )}
                  </div>

                  <FrameMockup
                    device={dev}
                    hasModules={hasModules}
                    size="hero"
                    mode={previewMode}
                    cacheBust={dev.renderCache?.renderedAt ?? dev.renderCache?.etag ?? 1}
                    className="my-2 w-full"
                  />

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {hasActiveScreen ? (
                      <>
                        <button
                          type="button"
                          disabled={renderingId === dev.id}
                          onClick={() => void handleForceRender(dev.id)}
                          className="studio-btn-primary"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${renderingId === dev.id ? "animate-spin" : ""}`}
                          />
                          {renderingId === dev.id
                            ? tr("Aktualisiere…", "Refreshing…")
                            : tr("Jetzt aktualisieren", "Refresh now")}
                        </button>
                        {dev.activeRotation && !dev.pinnedModuleInstanceId && (
                          <button
                            type="button"
                            disabled={rotatingId === dev.id}
                            onClick={() => void handleRotateNext(dev.id)}
                            className="studio-btn-secondary"
                            title={tr("Zur nächsten Anzeige in der Rotation wechseln", "Advance to next screen in rotation")}
                          >
                            <SkipForward className="h-3.5 w-3.5" />
                            {rotatingId === dev.id
                              ? tr("Wechsle…", "Switching…")
                              : tr("Nächstes Motiv", "Next Screen")}
                          </button>
                        )}
                        {dev.renderCache && (
                          <a
                            href={`/api/devices/${dev.id}/preview/image.bmp`}
                            className="studio-btn-secondary"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {tr("Bild laden", "Download BMP")}
                          </a>
                        )}
                      </>
                    ) : !hasModules ? (
                      <>
                        <button
                          type="button"
                          onClick={onOpenModules}
                          className="studio-btn-primary"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {tr("Anzeige anlegen", "Create Screen")}
                        </button>
                        {dev.renderCache && (
                          <a
                            href={`/api/devices/${dev.id}/preview/image.bmp`}
                            className="studio-btn-secondary"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {tr("Bild laden", "Download BMP")}
                          </a>
                        )}
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={onOpenSchedules}
                          className="studio-btn-primary"
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                          {tr("Zeitplan einrichten", "Set Up Schedule")}
                        </button>
                        <button
                          type="button"
                          disabled={renderingId === dev.id}
                          onClick={() => void handleForceRender(dev.id)}
                          className="studio-btn-secondary"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${renderingId === dev.id ? "animate-spin" : ""}`}
                          />
                          {renderingId === dev.id
                            ? tr("Aktualisiere…", "Refreshing…")
                            : tr("Jetzt aktualisieren", "Refresh now")}
                        </button>
                        {dev.renderCache && (
                          <a
                            href={`/api/devices/${dev.id}/preview/image.bmp`}
                            className="studio-btn-secondary"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {tr("Bild laden", "Download BMP")}
                          </a>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setQuickSendDevice(dev)}
                      className="studio-btn-secondary"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {tr("Spontan senden", "Quick Send")}
                    </button>
                  </div>
                </div>

                {/* Right: Telemetry, Timeline & Firmware Endpoints */}
                <div className="min-w-0 flex flex-col justify-between gap-5 p-5 sm:p-8 lg:col-span-7">
                  {/* Top Title & Action Row */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200/80 pb-4 dark:border-white/[0.08]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-bold tracking-tight text-stone-900 dark:text-white">
                          {dev.name}
                        </h2>
                        <span className="rounded-md bg-stone-200/80 px-2 py-0.5 font-mono text-xs font-semibold text-stone-700 dark:bg-white/[0.08] dark:text-zinc-300">
                          /{dev.slug}
                        </span>
                        {dev.pinnedModuleInstanceId && (
                          <span className="rounded-md bg-blue-500/15 px-2 py-0.5 text-[11px] font-bold text-blue-700 dark:text-blue-300">
                            {tr("ANGEPINNT", "PINNED")}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500 dark:text-zinc-400">
                        <span>
                          {tr("Aktive Anzeige:", "Active screen:")}{" "}
                          <strong className="text-stone-900 dark:text-zinc-100">
                            {dev.quickSend?.active
                              ? `${tr("Spontan-Bild", "Quick Send")}${dev.quickSend.label ? `: ${dev.quickSend.label}` : ""}`
                              : hasActiveScreen
                                ? dev.activeModuleName
                                : !hasModules
                                  ? tr(
                                      "Standby (keine Anzeige angelegt)",
                                      "Standby (no screens created)"
                                    )
                                  : tr(
                                      "Standby (kein Zeitplan aktiv)",
                                      "Standby (no active schedule)"
                                    )}
                          </strong>
                        </span>
                        {dev.quickSend?.active && (
                          <button
                            type="button"
                            disabled={clearingQuickSendId === dev.id}
                            onClick={() => void handleClearQuickSend(dev.id)}
                            className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-500/25 dark:text-amber-300"
                          >
                            × {tr("Beenden", "Clear")}
                          </button>
                        )}
                        {!hasActiveScreen && !dev.quickSend?.active && (
                          <button
                            type="button"
                            onClick={!hasModules ? onOpenModules : onOpenSchedules}
                            className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                          >
                            → {!hasModules ? tr("Anzeigen", "Screens") : tr("Zeitpläne", "Schedules")}
                          </button>
                        )}
                      </p>
                      {dev.activeRotation && !dev.pinnedModuleInstanceId && (
                        <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 rounded-lg bg-violet-500/10 px-2 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                          <Repeat className="h-3 w-3 shrink-0" />
                          <span>
                            Rotation {dev.activeRotation.currentIndex + 1}/
                            {dev.activeRotation.totalModules} ·{" "}
                            {tr("Nächstes:", "Next:")} {dev.activeRotation.nextModuleName}
                          </span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenDevice(dev.id)}
                      className="studio-btn-primary shrink-0"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      {tr("Einstellungen", "Settings")}
                    </button>
                  </div>

                  {/* 4 KPI Cards */}
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    {renderBatteryCard(dev)}

                    {/* Wi-Fi & Firmware */}
                    <div className="studio-subcard min-w-0 space-y-2 p-3.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
                        <span>{tr("WLAN & Firmware", "Wi-Fi & Firmware")}</span>
                        <Wifi className="h-3.5 w-3.5 shrink-0" />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <WifiSignalMeter rssi={dev.lastRssi} />
                          <span className="font-mono text-lg font-bold tabular-nums text-stone-900 dark:text-white">
                            {dev.lastRssi !== null ? `${dev.lastRssi} dBm` : "—"}
                          </span>
                        </div>
                        {dev.lastFirmwareVersion && (
                          <span className="rounded-md bg-stone-200/70 px-2 py-0.5 font-mono text-[11px] font-semibold text-stone-700 dark:bg-white/[0.08] dark:text-zinc-300">
                            v{dev.lastFirmwareVersion}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                        {tr("Auslöser:", "Trigger:")}{" "}
                        <span className="font-semibold text-stone-800 dark:text-zinc-200">
                          {formatWakeupReason(dev.lastWakeupReason, lang)}
                        </span>
                      </div>
                    </div>

                    {/* Next Refresh */}
                    <div className="studio-subcard min-w-0 space-y-1.5 p-3.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
                        <span>{tr("Nächster Abruf", "Next Refresh")}</span>
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                      </div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-base font-bold text-stone-900 dark:text-white">
                          {hasFutureWake
                            ? formatRelativeTime(dev.nextExpectedWakeAt, lang)
                            : tr("Wartet auf nächsten Abruf", "Waiting for next check-in")}
                        </span>
                        {hasFutureWake && (
                          <span className="font-mono text-xs tabular-nums text-stone-500 dark:text-zinc-400">
                            {new Date(dev.nextExpectedWakeAt!).toLocaleTimeString(
                              lang === "en" ? "en-US" : "de-DE",
                              { hour: "2-digit", minute: "2-digit" }
                            )}
                            {lang === "de" ? " Uhr" : ""}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                        {tr("Intervall:", "Interval:")}{" "}
                        <strong className="text-stone-800 dark:text-zinc-200">
                          {dev.lastSleepSeconds
                            ? formatDurationSeconds(dev.lastSleepSeconds, lang)
                            : formatDurationSeconds(dev.defaultIntervalSec, lang)}
                        </strong>
                      </div>
                    </div>

                    {/* Daily Budget & Quiet Hours */}
                    <div className="studio-subcard min-w-0 space-y-1.5 p-3.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
                        <span>{tr("Tages-Budget & Nachtruhe", "Daily Budget & Quiet Hours")}</span>
                        <span className="rounded bg-stone-200/80 px-1.5 py-0.5 font-mono text-[10px] text-stone-700 dark:bg-white/[0.08] dark:text-zinc-300">
                          {dev.quietHoursEnabled
                            ? `${dev.quietStart}–${dev.quietEnd}`
                            : tr("Aus", "Off")}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-mono text-lg font-bold tabular-nums text-stone-900 dark:text-white">
                          {dev.dailyWakeups}× / {tr("Tag", "day")}
                        </span>
                        <span className="text-[11px] text-stone-500 dark:text-zinc-400">
                          {dev.quietHoursEnabled
                            ? tr("Nachtruhe aktiv", "Quiet hours on")
                            : tr("Keine Nachtruhe", "No quiet hours")}
                        </span>
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                        {dev.ecoModeEnabled
                          ? `${tr("Sparmodus ab", "Eco mode below")} ${formatVoltageVolts(dev.ecoVoltageMv, lang)}`
                          : tr("Batterie-Sparmodus deaktiviert", "Battery saver off")}
                      </div>
                    </div>
                  </div>

                  {/* Embedded 24h Compact Timeline */}
                  {heroTimeline && <WakeupTimeline timeline={heroTimeline} compact />}

                  {/* Firmware Setup URLs (collapsible once connected) */}
                  <div className="studio-subcard min-w-0 p-4">
                    <button
                      type="button"
                      onClick={() => setEndpointsOpen((v) => !v)}
                      aria-expanded={endpointsOpen}
                      className="flex w-full items-center justify-between gap-2 text-left text-xs"
                    >
                      <span className="font-semibold text-stone-800 dark:text-zinc-200">
                        {tr("Einrichtungs-URLs (Offline-Firmware)", "Setup URLs (Offline Firmware)")}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-stone-500 dark:text-zinc-400">
                        {endpointsOpen
                          ? tr("Max. 128 Zeichen", "128 char limit")
                          : tr("Anzeigen", "Show")}
                        {endpointsOpen ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </span>
                    </button>

                    {endpointsOpen && (
                      <div className="mt-3 space-y-2.5 border-t border-stone-200/70 pt-3 dark:border-white/[0.06]">
                        <EndpointRow
                          label={tr("Bild-URL", "Image URL")}
                          url={imgUrl}
                          showCounter
                        />
                        <EndpointRow
                          label={tr("Einstellungs-URL", "Settings URL")}
                          url={settingsUrl}
                          showCounter
                        />
                        <p className="text-[11px] text-stone-500 dark:text-zinc-400">
                          {tr(
                            "Tipp: 2× Reset (< 3 s) startet die Bluetooth-Einrichtung sofort ohne 30 s Wartezeit.",
                            "Tip: Pressing Reset twice (< 3s) enters Bluetooth setup immediately without waiting 30s."
                          )}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()
      ) : (
        /* MULTI-FRAME GRID */
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {devices.map((dev) => {
            const imgUrl = `${baseUrl}/d/${dev.slug}/i.bmp`;
            const settingsUrl = `${baseUrl}/d/${dev.slug}/s.json`;
            const hasActiveScreen = Boolean(dev.activeModuleInstanceId);

            return (
              <div
                key={dev.id}
                className="studio-card flex min-w-0 flex-col overflow-hidden sm:flex-row"
              >
                <div className="gallery-stage flex shrink-0 items-center justify-center border-b border-stone-200/80 p-5 sm:w-[235px] sm:border-b-0 sm:border-r dark:border-white/[0.08]">
                  <FrameMockup
                    device={dev}
                    hasModules={hasModules}
                    size="card"
                    cacheBust={dev.renderCache?.renderedAt ?? dev.renderCache?.etag ?? 1}
                  />
                </div>

                <div className="flex min-w-0 flex-1 flex-col justify-between gap-4 p-5">
                  <div className="min-w-0 space-y-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h2 className="truncate text-base font-bold text-stone-900 dark:text-white">
                            {dev.name}
                          </h2>
                          <span className="shrink-0 rounded bg-stone-200/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-stone-700 dark:bg-white/[0.08] dark:text-zinc-300">
                            /{dev.slug}
                          </span>
                        </div>
                        <p className="truncate text-xs text-stone-500 dark:text-zinc-400">
                          {dev.quickSend?.active
                            ? `${tr("Spontan-Bild", "Quick Send")}${dev.quickSend.label ? `: ${dev.quickSend.label}` : ""}`
                            : hasActiveScreen
                              ? dev.activeModuleName
                              : !hasModules
                                ? tr("Standby (keine Anzeige angelegt)", "Standby (no screens created)")
                                : tr("Standby (kein Zeitplan aktiv)", "Standby (no active schedule)")}
                        </p>
                        {dev.quickSend?.active && (
                          <button
                            type="button"
                            disabled={clearingQuickSendId === dev.id}
                            onClick={() => void handleClearQuickSend(dev.id)}
                            className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-800 hover:bg-amber-500/25 dark:text-amber-300"
                          >
                            × {tr("Spontan-Bild beenden", "Clear Quick Send")}
                          </button>
                        )}
                        {dev.activeRotation && !dev.pinnedModuleInstanceId && (
                          <p className="mt-0.5 inline-flex items-center gap-1 truncate text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                            <Repeat className="h-3 w-3 shrink-0" />
                            Rotation {dev.activeRotation.currentIndex + 1}/
                            {dev.activeRotation.totalModules} · {tr("Nächstes:", "Next:")}{" "}
                            {dev.activeRotation.nextModuleName}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenDevice(dev.id)}
                        className="studio-btn-secondary shrink-0 !px-2.5 !py-1.5"
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                        {tr("Einstellungen", "Settings")}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {renderBatteryCard(dev)}

                      <div className="studio-subcard min-w-0 space-y-1.5 p-3.5 text-xs">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
                          <span>{tr("WLAN & Budget", "Wi-Fi & Budget")}</span>
                          <WifiSignalMeter rssi={dev.lastRssi} />
                        </div>
                        <div className="font-mono font-bold tabular-nums text-stone-900 dark:text-white">
                          {dev.lastRssi !== null ? `${dev.lastRssi} dBm` : "—"} ·{" "}
                          {dev.dailyWakeups}× / {tr("Tag", "day")}
                        </div>
                        <div className="truncate text-[11px] text-stone-500 dark:text-zinc-400">
                          {tr("Kontakt:", "Seen:")} {formatRelativeTime(dev.lastSeenAt, lang)}
                        </div>
                      </div>
                    </div>

                    <div className="studio-subcard min-w-0 space-y-2 p-3">
                      <EndpointRow label={tr("Bild-URL", "Image URL")} url={imgUrl} compact />
                      <EndpointRow label={tr("JSON-URL", "JSON URL")} url={settingsUrl} compact />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {hasActiveScreen ? (
                      <>
                        <button
                          type="button"
                          disabled={renderingId === dev.id}
                          onClick={() => void handleForceRender(dev.id)}
                          className="studio-btn-primary"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${renderingId === dev.id ? "animate-spin" : ""}`}
                          />
                          {renderingId === dev.id
                            ? tr("Aktualisiere…", "Refreshing…")
                            : tr("Aktualisieren", "Refresh")}
                        </button>
                        {dev.activeRotation && !dev.pinnedModuleInstanceId && (
                          <button
                            type="button"
                            disabled={rotatingId === dev.id}
                            onClick={() => void handleRotateNext(dev.id)}
                            className="studio-btn-secondary"
                          >
                            <SkipForward className="h-3.5 w-3.5" />
                            {rotatingId === dev.id ? "…" : tr("Nächstes Motiv", "Next Screen")}
                          </button>
                        )}
                      </>
                    ) : !hasModules ? (
                      <button
                        type="button"
                        onClick={onOpenModules}
                        className="studio-btn-primary"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {tr("Anzeige anlegen", "Create Screen")}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={onOpenSchedules}
                          className="studio-btn-primary"
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                          {tr("Zeitplan einrichten", "Set Up Schedule")}
                        </button>
                        <button
                          type="button"
                          disabled={renderingId === dev.id}
                          onClick={() => void handleForceRender(dev.id)}
                          className="studio-btn-secondary"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${renderingId === dev.id ? "animate-spin" : ""}`}
                          />
                          {renderingId === dev.id
                            ? tr("Aktualisiere…", "Refreshing…")
                            : tr("Aktualisieren", "Refresh")}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setQuickSendDevice(dev)}
                      className="studio-btn-secondary"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {tr("Spontan senden", "Quick Send")}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        ariaLabelledBy="add-frame-modal-title"
      >
        <form
          onSubmit={(e) => void handleCreateDevice(e)}
          className="studio-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-6 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-stone-200 pb-3 dark:border-white/[0.08]">
            <h2
              id="add-frame-modal-title"
              className="text-base font-bold text-stone-900 dark:text-white"
            >
              {tr("Neuen OpenPaper Rahmen hinzufügen", "Add OpenPaper Frame")}
            </h2>
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 dark:text-zinc-400 dark:hover:bg-white/[0.08]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Rahmenname", "Frame Name")}
              </label>
              <input
                required
                type="text"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (!newSlug) {
                    setNewSlug(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/(^-|-$)/g, "")
                        .slice(0, 16)
                    );
                  }
                }}
                placeholder={tr("z. B. Wohnzimmer Querformat", "e.g. Living Room Landscape")}
                className="studio-input mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Kurz-Adresse (z. B. 2 oder buero)", "Short URL Name (e.g. 2 or office)")}
              </label>
              <input
                required
                pattern="[a-zA-Z0-9-]+"
                type="text"
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                placeholder="2"
                className="studio-input mt-1 font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  {tr("paperlesspaper Modell", "paperlesspaper Model")}
                </label>
                <select
                  value={newModel}
                  onChange={(e) => handleModelChange(e.target.value as "epd13" | "epd7")}
                  className="studio-input mt-1"
                >
                  <option value="epd13">OpenPaper L (13.3")</option>
                  <option value="epd7">OpenPaper 7 (7.3")</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  {tr("Ausrichtung", "Orientation")}
                </label>
                <select
                  value={newOrient}
                  onChange={(e) =>
                    setNewOrient(e.target.value as "portrait" | "landscape" | "auto")
                  }
                  className="studio-input mt-1"
                >
                  <option value="portrait">{tr("Hochformat", "Portrait")}</option>
                  <option value="landscape">{tr("Querformat", "Landscape")}</option>
                  <option value="auto">{tr("Auto (Sensor)", "Auto (Sensor)")}</option>
                </select>
              </div>
            </div>

            <div className="studio-subcard p-3.5">
              <FrameColorPicker
                model={newModel}
                value={newFrameColor}
                onChange={setNewFrameColor}
              />
            </div>

            {createError && (
              <div className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
                {createError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="studio-btn-secondary"
              >
                {tr("Abbrechen", "Cancel")}
              </button>
              <button type="submit" disabled={creating} className="studio-btn-primary">
                {creating ? tr("Füge hinzu…", "Adding…") : tr("Hinzufügen", "Add Frame")}
              </button>
            </div>
          </div>
        </form>
      </Modal>
      <QuickSendModal
        device={quickSendDevice}
        onClose={() => setQuickSendDevice(null)}
        onSent={onRefresh}
      />
    </div>
  );
};
