import React, { useEffect, useState } from "react";
import {
  Battery,
  Clock,
  Download,
  Eye,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Settings2,
  SkipForward,
  Sparkles,
  Wifi,
  X,
  Zap,
} from "lucide-react";
import {
  resolveFrameColorForModel,
  type DeviceDto,
  type DeviceTimelineDto,
  type FrameColorId,
  type SystemInfoDto,
} from "@openpaper/shared";
import { api, formatDurationSeconds, formatRelativeTime } from "../api";
import { FrameColorPicker } from "../components/FrameColorPicker";
import { FrameMockup } from "../components/FrameMockup";
import { CopyPill } from "../components/ui";
import { WakeupSimulatorModal } from "../components/WakeupSimulatorModal";
import { WakeupTimeline } from "../components/WakeupTimeline";
import { useI18n } from "../i18n";

interface DashboardPageProps {
  devices: DeviceDto[];
  systemInfo: SystemInfoDto | null;
  onRefresh: () => Promise<void>;
  onOpenDevice: (deviceId: string) => void;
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
  systemInfo,
  onRefresh,
  onOpenDevice,
}) => {
  const { lang, tr } = useI18n();
  const [renderingId, setRenderingId] = useState<string | null>(null);
  const [rotatingId, setRotatingId] = useState<string | null>(null);
  const [simDevice, setSimDevice] = useState<DeviceDto | null>(null);
  const [previewMode, setPreviewMode] = useState<"sim" | "orig">("sim");
  const [heroTimeline, setHeroTimeline] = useState<DeviceTimelineDto | null>(null);
  const [switchingChem, setSwitchingChem] = useState(false);

  // Add device modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newModel, setNewModel] = useState<"epd13" | "epd7">("epd13");
  const [newFrameColor, setNewFrameColor] = useState<FrameColorId>("natural-ash");
  const [newOrient, setNewOrient] = useState<"portrait" | "landscape" | "auto">("landscape");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const singleHeroDevice = devices.length === 1 ? devices[0]! : null;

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
        httpAuthUser: "",
      });
      setShowAddModal(false);
      setNewName("");
      setNewSlug("");
      setNewFrameColor("natural-ash");
      await onRefresh();
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : tr("Fehler beim Anlegen", "Failed to create frame")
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
      <div className="studio-subcard min-w-0 p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
          <span className="truncate">
            {tr("Batterie", "Battery")} · {dev.batteryChemistry === "alkaline" ? "Alkaline" : "NiMH"}
          </span>
          <Battery className="h-3.5 w-3.5 shrink-0" />
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="font-mono text-lg font-bold tabular-nums text-stone-900 dark:text-white">
            {dev.battery.voltageMv !== null
              ? `${(dev.battery.voltageMv / 1000).toFixed(2)} V`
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

        {isHighAlkalineHint && (
          <button
            type="button"
            disabled={switchingChem}
            onClick={() => void handleSwitchAlkaline(dev)}
            className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-500/25 dark:text-amber-300"
          >
            <Zap className="h-3 w-3 shrink-0" />
            {(dev.lastVoltageMv! / 1000).toFixed(2)} V{" "}
            {tr("erkannt → Auf Alkaline umstellen", "detected -> Switch to Alkaline")}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-white">
            {tr("Deine paperlesspaper OpenPaper Rahmen", "Your paperlesspaper OpenPaper Frames")}
          </h1>
          <p className="text-sm text-stone-500 dark:text-zinc-400">
            {tr(
              "Realistische Rahmenvorschau, Batterie-Telemetrie und prädiktive Zeitsteuerung für OpenPaper L & 7.",
              "True-to-life frame preview, battery telemetry, and predictive scheduling for OpenPaper L & 7."
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="studio-btn-primary"
        >
          <Plus className="h-4 w-4" />
          {tr("Neuer OpenPaper Rahmen", "Add OpenPaper Frame")}
        </button>
      </div>

      {/* SINGLE-DEVICE FLAGSHIP HERO STUDIO */}
      {singleHeroDevice ? (
        (() => {
          const dev = singleHeroDevice;
          const imgUrl = `${baseUrl}/d/${dev.slug}/i.bmp`;
          const settingsUrl = `${baseUrl}/d/${dev.slug}/s.json`;

          return (
            <div className="studio-card overflow-hidden">
              <div className="grid lg:grid-cols-12">
                {/* Left: Gallery Spotlight Stage */}
                <div className="gallery-stage flex flex-col items-center justify-between gap-5 border-b border-stone-200/80 p-6 sm:p-8 lg:col-span-5 lg:border-b-0 lg:border-r dark:border-white/[0.08]">
                  <div className="flex w-full items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-900/5 px-2.5 py-1 text-[11px] font-semibold text-stone-700 dark:bg-white/[0.07] dark:text-zinc-300">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          dev.lastSeenAt ? "bg-emerald-500" : "bg-amber-400"
                        }`}
                      />
                      {dev.lastSeenAt
                        ? `${tr("Aktiv", "Online")} · ${formatRelativeTime(dev.lastSeenAt, lang)}`
                        : tr("Wartet auf ersten Abruf", "Waiting for first wakeup")}
                    </span>

                    <div className="inline-flex rounded-lg border border-stone-300/80 bg-white/80 p-0.5 text-[11px] dark:border-white/10 dark:bg-white/[0.05]">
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
                  </div>

                  <FrameMockup
                    device={dev}
                    size="hero"
                    mode={previewMode}
                    cacheBust={dev.renderCache?.renderedAt ?? dev.renderCache?.etag ?? 1}
                    className="my-2 w-full"
                  />

                  <div className="flex flex-wrap items-center justify-center gap-2">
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
                        ? tr("Rendere…", "Rendering…")
                        : tr("Jetzt neu rendern", "Render Now")}
                    </button>
                    {dev.activeRotation && !dev.pinnedModuleInstanceId && (
                      <button
                        type="button"
                        disabled={rotatingId === dev.id}
                        onClick={() => void handleRotateNext(dev.id)}
                        className="studio-btn-secondary"
                        title={tr("Zum nächsten Modul der Rotation wechseln", "Advance to next module in rotation")}
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                        {rotatingId === dev.id
                          ? tr("Wechsle…", "Switching…")
                          : tr("Nächstes Motiv", "Next Module")}
                      </button>
                    )}
                    <a
                      href={`/api/devices/${dev.id}/preview/image.bmp`}
                      className="studio-btn-secondary"
                    >
                      <Download className="h-3.5 w-3.5" />
                      4-Bit BMP
                    </a>
                  </div>
                </div>

                {/* Right: Telemetry, Timeline & Firmware Endpoints */}
                <div className="min-w-0 flex flex-col justify-between gap-5 p-6 sm:p-8 lg:col-span-7">
                  {/* Top Title & Action Row */}
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200/80 pb-4 dark:border-white/[0.08]">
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
                      <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
                        {tr("Aktives Motiv:", "Active Module:")}{" "}
                        <strong className="text-stone-900 dark:text-zinc-100">
                          {dev.activeModuleName ?? tr("Kein Modul zugewiesen", "No module assigned")}
                        </strong>
                        {dev.renderCache?.renderDurationMs != null && (
                          <span className="ml-2 font-mono text-[11px] text-stone-400 dark:text-zinc-500">
                            · {dev.renderCache.renderDurationMs} ms
                          </span>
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

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSimDevice(dev)}
                        className="studio-btn-secondary"
                      >
                        <Play className="h-3.5 w-3.5" />
                        {tr("Abruf simulieren", "Simulate Wakeup")}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenDevice(dev.id)}
                        className="studio-btn-primary"
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                        {tr("Konfigurieren", "Configure")}
                      </button>
                    </div>
                  </div>

                  {/* 4 KPI Cards */}
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    {renderBatteryCard(dev)}

                    {/* Wi-Fi & Firmware */}
                    <div className="studio-subcard min-w-0 p-3.5 space-y-2">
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
                        {tr("Letzter Wakeup-Grund:", "Last wakeup reason:")}{" "}
                        <span className="font-semibold text-stone-800 dark:text-zinc-200">
                          {dev.lastWakeupReason ?? "—"}
                        </span>
                      </div>
                    </div>

                    {/* Next Wakeup */}
                    <div className="studio-subcard min-w-0 p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
                        <span>{tr("Nächstes Aufwachen", "Next Wakeup")}</span>
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                      </div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-base font-bold text-stone-900 dark:text-white">
                          {dev.nextExpectedWakeAt
                            ? formatRelativeTime(dev.nextExpectedWakeAt, lang)
                            : tr("Beim nächsten Takt", "On next tick")}
                        </span>
                        {dev.nextExpectedWakeAt && (
                          <span className="font-mono text-xs tabular-nums text-stone-500 dark:text-zinc-400">
                            {new Date(dev.nextExpectedWakeAt).toLocaleTimeString(
                              lang === "en" ? "en-US" : "de-DE",
                              { hour: "2-digit", minute: "2-digit" }
                            )}
                            {lang === "de" ? " Uhr" : ""}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                        {tr("Schlafintervall:", "Sleep interval:")}{" "}
                        <strong className="text-stone-800 dark:text-zinc-200">
                          {dev.lastSleepSeconds
                            ? formatDurationSeconds(dev.lastSleepSeconds, lang)
                            : formatDurationSeconds(dev.defaultIntervalSec, lang)}
                        </strong>
                      </div>
                    </div>

                    {/* Daily Budget & Quiet Hours */}
                    <div className="studio-subcard min-w-0 p-3.5 space-y-1.5">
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
                          {tr("Eco ab", "Eco below")} {(dev.ecoVoltageMv / 1000).toFixed(2)} V
                        </span>
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                        HTTP-Cache (ETag):{" "}
                        <code className="font-mono text-stone-700 dark:text-zinc-300">
                          {dev.renderCache?.etag ?? "—"}
                        </code>
                      </div>
                    </div>
                  </div>

                  {/* Embedded 24h Compact Timeline */}
                  {heroTimeline && <WakeupTimeline timeline={heroTimeline} compact />}

                  {/* Firmware URLs */}
                  <div className="studio-subcard min-w-0 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-stone-800 dark:text-zinc-200">
                        {tr("Offline-Firmware-Endpunkte", "Offline Firmware Endpoints")}
                      </span>
                      <span className="font-mono text-[11px] text-stone-500 dark:text-zinc-400">
                        {tr("Max. 128 Zeichen Limit", "128 char limit")}
                      </span>
                    </div>
                    {[
                      { label: tr("Download-URL", "Download URL"), val: imgUrl },
                      { label: tr("Settings-JSON", "Settings JSON"), val: settingsUrl },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex flex-wrap items-center gap-2 sm:flex-nowrap"
                      >
                        <span className="w-24 shrink-0 text-xs text-stone-500 dark:text-zinc-400">
                          {row.label}
                        </span>
                        <code className="min-w-0 flex-1 truncate rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-stone-800 dark:border-white/[0.08] dark:bg-[#0b0e14] dark:text-zinc-200">
                          {row.val}
                        </code>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-stone-400 dark:text-zinc-500">
                          {row.val.length}/128
                        </span>
                        <CopyPill value={row.val} label={row.label} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })()
      ) : (
        /* MULTI-DEVICE GRID */
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {devices.map((dev) => {
            const imgUrl = `${baseUrl}/d/${dev.slug}/i.bmp`;
            const settingsUrl = `${baseUrl}/d/${dev.slug}/s.json`;

            return (
              <div
                key={dev.id}
                className="studio-card min-w-0 overflow-hidden flex flex-col sm:flex-row"
              >
                <div className="gallery-stage flex shrink-0 items-center justify-center border-b border-stone-200/80 p-5 sm:w-[235px] sm:border-b-0 sm:border-r dark:border-white/[0.08]">
                  <FrameMockup
                    device={dev}
                    size="card"
                    cacheBust={dev.renderCache?.renderedAt ?? dev.renderCache?.etag ?? 1}
                  />
                </div>

                <div className="min-w-0 flex flex-1 flex-col justify-between gap-4 p-5">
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
                          {dev.activeModuleName ?? tr("Kein Modul", "No module")}
                        </p>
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
                        Details
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {renderBatteryCard(dev)}

                      <div className="studio-subcard min-w-0 p-3.5 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
                          <span>{tr("WLAN & Takt", "Wi-Fi & Cadence")}</span>
                          <WifiSignalMeter rssi={dev.lastRssi} />
                        </div>
                        <div className="font-mono font-bold tabular-nums text-stone-900 dark:text-white">
                          {dev.lastRssi !== null ? `${dev.lastRssi} dBm` : "—"} ·{" "}
                          {dev.dailyWakeups}×/{tr("T", "d")}
                        </div>
                        <div className="truncate text-[11px] text-stone-500 dark:text-zinc-400">
                          {tr("Kontakt:", "Seen:")} {formatRelativeTime(dev.lastSeenAt, lang)}
                        </div>
                      </div>
                    </div>

                    <div className="studio-subcard min-w-0 p-3 space-y-2">
                      {[
                        { label: tr("Bild", "Image"), val: imgUrl },
                        { label: "JSON", val: settingsUrl },
                      ].map((row) => (
                        <div key={row.label} className="flex min-w-0 items-center gap-2">
                          <span className="w-12 shrink-0 text-[11px] text-stone-500 dark:text-zinc-400">
                            {row.label}
                          </span>
                          <code className="min-w-0 flex-1 truncate rounded bg-white px-2 py-1 font-mono text-[11px] text-stone-800 ring-1 ring-stone-200 dark:bg-[#0b0e14] dark:text-zinc-200 dark:ring-white/[0.08]">
                            {row.val}
                          </code>
                          <CopyPill value={row.val} />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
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
                        ? tr("Rendere…", "Rendering…")
                        : tr("Neu rendern", "Re-render")}
                    </button>
                    {dev.activeRotation && !dev.pinnedModuleInstanceId && (
                      <button
                        type="button"
                        disabled={rotatingId === dev.id}
                        onClick={() => void handleRotateNext(dev.id)}
                        className="studio-btn-secondary"
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                        {rotatingId === dev.id ? "…" : tr("Nächstes Motiv", "Next Module")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSimDevice(dev)}
                      className="studio-btn-secondary"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {tr("Simulieren", "Simulate")}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {simDevice && (
        <WakeupSimulatorModal
          device={simDevice}
          onClose={() => setSimDevice(null)}
          onCompleted={() => void onRefresh()}
        />
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleCreateDevice(e)}
            className="studio-card w-full max-w-lg p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 dark:border-white/[0.08]">
              <h2 className="text-base font-bold text-stone-900 dark:text-white">
                {tr("Neuen paperlesspaper OpenPaper Rahmen anlegen", "Add paperlesspaper OpenPaper Frame")}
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
                  Name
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
                  {tr("Kurzer URL-Slug (z. B. 2 oder buero)", "Short URL Slug (e.g. 2 or office)")}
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
                  {creating ? tr("Lege an…", "Creating…") : tr("Anlegen", "Create")}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
