import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  Download,
  Frame,
  Layers,
  Pin,
  PinOff,
  RefreshCw,
  Repeat,
  Save,
  SkipForward,
  Trash2,
} from "lucide-react";
import {
  DISPLAY_PROFILES,
  resolveFrameColorForModel,
  type DeviceDto,
  type FrameColorId,
  type ModuleInstanceDto,
  type TelemetryLogDto,
} from "@openpaper/shared";
import { api, formatDurationSeconds } from "../api";
import { BatteryChart } from "../components/BatteryChart";
import { EInkPreview } from "../components/EInkPreview";
import { FrameColorPicker } from "../components/FrameColorPicker";
import { FrameMockup } from "../components/FrameMockup";
import {
  formatVoltageVolts,
  formatWakeupReason,
  Switch,
  Time24Input,
} from "../components/ui";
import { useI18n } from "../i18n";

interface DeviceDetailPageProps {
  device: DeviceDto;
  modules: ModuleInstanceDto[];
  onBack: () => void;
  onUpdated: () => Promise<void>;
}

export const DeviceDetailPage: React.FC<DeviceDetailPageProps> = ({
  device,
  modules,
  onBack,
  onUpdated,
}) => {
  const { lang, tr } = useI18n();
  const [telemetry, setTelemetry] = useState<TelemetryLogDto[]>([]);
  const [rendering, setRendering] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [previewKind, setPreviewKind] = useState<"frame" | "split">("frame");

  const [name, setName] = useState(device.name);
  const [slug, setSlug] = useState(device.slug);
  const [model, setModel] = useState(device.model);
  const [frameColor, setFrameColor] = useState<FrameColorId>(device.frameColor);
  const [orientationMode, setOrientationMode] = useState(device.orientationMode);
  const [landscapeRotation, setLandscapeRotation] = useState<90 | 270>(device.landscapeRotation);
  const [batteryChemistry, setBatteryChemistry] = useState(device.batteryChemistry);
  const [ecoModeEnabled, setEcoModeEnabled] = useState(device.ecoModeEnabled);
  const [ecoVoltageMv, setEcoVoltageMv] = useState(device.ecoVoltageMv);
  const [ecoMultiplier, setEcoMultiplier] = useState(device.ecoMultiplier);
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(device.quietHoursEnabled);
  const [quietStart, setQuietStart] = useState(device.quietStart);
  const [quietEnd, setQuietEnd] = useState(device.quietEnd);
  const [defaultIntervalSec, setDefaultIntervalSec] = useState(device.defaultIntervalSec);
  const [motionWakeup, setMotionWakeup] = useState(device.motionWakeup);
  const [autoRotation, setAutoRotation] = useState(device.autoRotation);
  const [buttonWakeupAction, setButtonWakeupAction] = useState(device.buttonWakeupAction);
  const [httpAuthUser, setHttpAuthUser] = useState(device.httpAuthUser);
  const [httpAuthPassword, setHttpAuthPassword] = useState("");
  const [pinId, setPinId] = useState(device.pinnedModuleInstanceId ?? "");

  const intervalPresets =
    lang === "en"
      ? [
          { sec: 900, label: "15m" },
          { sec: 1800, label: "30m" },
          { sec: 3600, label: "1h" },
          { sec: 10800, label: "3h" },
          { sec: 21600, label: "6h" },
          { sec: 86400, label: "24h" },
        ]
      : [
          { sec: 900, label: "15 Min." },
          { sec: 1800, label: "30 Min." },
          { sec: 3600, label: "1 Std." },
          { sec: 10800, label: "3 Std." },
          { sec: 21600, label: "6 Std." },
          { sec: 86400, label: "24 Std." },
        ];

  const loadTelemetry = async () => {
    const rows = await api.getDeviceTelemetry(device.id);
    setTelemetry(rows);
  };

  useEffect(() => {
    void loadTelemetry();
  }, [device.id, device.lastSeenAt]);

  useEffect(() => {
    setName(device.name);
    setSlug(device.slug);
    setModel(device.model);
    setFrameColor(device.frameColor);
    setOrientationMode(device.orientationMode);
    setLandscapeRotation(device.landscapeRotation);
    setBatteryChemistry(device.batteryChemistry);
    setEcoModeEnabled(device.ecoModeEnabled);
    setEcoVoltageMv(device.ecoVoltageMv);
    setEcoMultiplier(device.ecoMultiplier);
    setQuietHoursEnabled(device.quietHoursEnabled);
    setQuietStart(device.quietStart);
    setQuietEnd(device.quietEnd);
    setDefaultIntervalSec(device.defaultIntervalSec);
    setMotionWakeup(device.motionWakeup);
    setAutoRotation(device.autoRotation);
    setButtonWakeupAction(device.buttonWakeupAction);
    setHttpAuthUser(device.httpAuthUser);
    setPinId(device.pinnedModuleInstanceId ?? "");
  }, [device]);

  const handleModelChange = (nextModel: "epd13" | "epd7") => {
    setModel(nextModel);
    setFrameColor((prev) => resolveFrameColorForModel(nextModel, prev));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    try {
      await api.updateDevice(device.id, {
        name,
        slug,
        model,
        frameColor: resolveFrameColorForModel(model, frameColor),
        orientationMode,
        landscapeRotation,
        batteryChemistry,
        ecoModeEnabled,
        ecoVoltageMv,
        ecoMultiplier,
        quietHoursEnabled,
        quietStart,
        quietEnd,
        defaultIntervalSec,
        motionWakeup,
        autoRotation,
        buttonWakeupAction,
        httpAuthUser,
        ...(httpAuthPassword !== "" ? { httpAuthPassword } : {}),
      });
      setHttpAuthPassword("");
      setSaveMessage(
        tr(
          "Einstellungen gespeichert und Anzeige aktualisiert.",
          "Frame settings saved and screen updated."
        )
      );
      await onUpdated();
    } catch (err) {
      setSaveMessage(
        err instanceof Error ? err.message : tr("Speichern fehlgeschlagen", "Failed to save")
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRender = async () => {
    setRendering(true);
    try {
      await api.renderDevice(device.id);
      await onUpdated();
    } finally {
      setRendering(false);
    }
  };

  const handleRotateNext = async () => {
    setRotating(true);
    try {
      await api.rotateNextDevice(device.id);
      await onUpdated();
    } finally {
      setRotating(false);
    }
  };

  const handleApplyPin = async (targetId: string | null) => {
    setRendering(true);
    try {
      await api.pinDeviceModule(device.id, targetId);
      await onUpdated();
    } finally {
      setRendering(false);
    }
  };

  const handleDelete = async () => {
    if (
      !window.confirm(
        tr(`Rahmen „${device.name}“ wirklich entfernen?`, `Remove frame "${device.name}"?`)
      )
    ) {
      return;
    }
    await api.deleteDevice(device.id);
    await onUpdated();
    onBack();
  };

  const bust = encodeURIComponent(
    device.renderCache?.renderedAt ?? device.renderCache?.etag ?? "1"
  );
  const orientation =
    device.renderCache?.orientation ??
    (orientationMode === "landscape" ? "landscape" : "portrait");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
          <button type="button" onClick={onBack} className="studio-btn-secondary shrink-0">
            <ArrowLeft className="h-4 w-4" />
            {tr("Übersicht", "Overview")}
          </button>
          <div className="min-w-0 w-full sm:w-auto">
            <h1 className="break-words text-xl font-bold text-stone-900 sm:text-2xl dark:text-white">
              {device.name}
            </h1>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              <span className="font-mono">/{device.slug}</span> ·{" "}
              {DISPLAY_PROFILES[model].shortName}
            </p>
            {device.quickSend?.active && (
              <div className="mt-1.5 inline-flex flex-wrap items-center gap-2 rounded-lg bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                <span>
                  {tr("Spontan-Bild aktiv", "Quick Send active")}
                  {device.quickSend.label ? `: ${device.quickSend.label}` : ""}
                </span>
                <button
                  type="button"
                  disabled={rendering}
                  onClick={async () => {
                    setRendering(true);
                    try {
                      await api.clearQuickSendDevice(device.id);
                      await onUpdated();
                    } finally {
                      setRendering(false);
                    }
                  }}
                  className="underline hover:no-underline"
                >
                  {tr("Beenden", "Clear")}
                </button>
              </div>
            )}
            {device.battery.health === "cutoff" && (
              <div className="mt-1.5 rounded-lg border border-red-300 bg-red-500/15 px-2.5 py-1 text-[11px] font-semibold text-red-700 dark:border-red-500/30 dark:text-red-300">
                {tr(
                  "Achtung: ≤ 4,00 V Abschaltgrenze der Offline-Firmware erreicht — bitte Batterien wechseln.",
                  "Warning: ≤ 4.00 V offline firmware battery cutoff reached — please replace batteries."
                )}
              </div>
            )}
            {device.activeRotation && !device.pinnedModuleInstanceId && (
              <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 rounded-lg bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                <Repeat className="h-3 w-3 shrink-0" />
                Rotation {device.activeRotation.currentIndex + 1}/
                {device.activeRotation.totalModules} · {tr("Nächstes:", "Next:")}{" "}
                {device.activeRotation.nextModuleName}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 sm:shrink-0">
          <button
            type="button"
            onClick={() => void handleRender()}
            disabled={rendering}
            className="studio-btn-primary"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${rendering ? "animate-spin" : ""}`} />
            {rendering
              ? tr("Aktualisiere…", "Refreshing…")
              : tr("Jetzt aktualisieren", "Refresh now")}
          </button>
          {device.activeRotation && !device.pinnedModuleInstanceId && (
            <button
              type="button"
              onClick={() => void handleRotateNext()}
              disabled={rotating}
              className="studio-btn-secondary"
            >
              <SkipForward className="h-3.5 w-3.5" />
              {rotating
                ? tr("Wechsle…", "Switching…")
                : tr("Nächstes Motiv", "Next Screen")}
            </button>
          )}
          {device.renderCache && (
            <a
              href={`/api/devices/${device.id}/preview/image.bmp`}
              className="studio-btn-secondary"
            >
              <Download className="h-3.5 w-3.5" />
              {tr("Bild laden", "Download BMP")}
            </a>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-5">
          <div className="studio-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-stone-900 dark:text-white">
                {tr("Vorschau", "Frame Preview")}
              </h2>

              <div className="inline-flex rounded-xl border border-stone-200 bg-stone-100 p-1 text-xs dark:border-white/[0.08] dark:bg-white/[0.04]">
                <button
                  type="button"
                  onClick={() => setPreviewKind("frame")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition ${
                    previewKind === "frame"
                      ? "bg-white text-stone-950 shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                      : "text-stone-600 dark:text-zinc-400"
                  }`}
                >
                  <Frame className="h-3.5 w-3.5" />
                  {tr("Rahmen", "Frame")}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewKind("split")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition ${
                    previewKind === "split"
                      ? "bg-white text-stone-950 shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                      : "text-stone-600 dark:text-zinc-400"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  {tr("Display-Vergleich", "Panel Compare")}
                </button>
              </div>
            </div>

            {previewKind === "frame" ? (
              <div className="gallery-stage flex flex-col items-center justify-center rounded-2xl border border-stone-200/80 p-5 sm:p-6 dark:border-white/[0.08]">
                <FrameMockup
                  device={device}
                  hasModules={modules.some((m) => m.enabled)}
                  size="hero"
                  modelOverride={model}
                  frameColorOverride={frameColor}
                  orientationOverride={
                    orientationMode === "auto" ? orientation : orientationMode
                  }
                  cacheBust={bust}
                />
              </div>
            ) : !device.renderCache ? (
              <div className="studio-subcard p-6 text-center text-xs text-stone-500 dark:text-zinc-400">
                {tr(
                  "Noch keine Vorschau vorhanden — klicke oben auf „Jetzt aktualisieren“.",
                  "No preview available yet — click Refresh now above."
                )}
              </div>
            ) : (
              <EInkPreview
                simSrc={`/api/devices/${device.id}/preview/sim.png?t=${bust}`}
                origSrc={`/api/devices/${device.id}/preview/orig.png?t=${bust}`}
                orientation={orientation}
                loading={rendering}
                caption={
                  device.renderCache
                    ? `${device.renderCache.logicalWidth}×${device.renderCache.logicalHeight} px`
                    : undefined
                }
              />
            )}
          </div>

          <div className="studio-card space-y-3 p-5">
            <h2 className="text-sm font-bold text-stone-900 dark:text-white">
              {tr("Anzeige festpinnen", "Pin Screen")}
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              {tr(
                "Zeigt eine Anzeige dauerhaft an und pausiert den Zeitplan, bis du sie wieder löst.",
                "Continuously locks one screen onto this frame and pauses schedules until unpinned."
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <select
                value={pinId}
                onChange={(e) => setPinId(e.target.value)}
                className="studio-input min-w-0 flex-1"
              >
                <option value="">
                  {tr("— Automatisch per Zeitplan —", "— Follow active schedule —")}
                </option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!pinId || rendering}
                onClick={() => void handleApplyPin(pinId || null)}
                className="studio-btn-primary shrink-0"
              >
                <Pin className="h-3.5 w-3.5" />
                {tr("Festpinnen", "Pin")}
              </button>
              {device.pinnedModuleInstanceId && (
                <button
                  type="button"
                  onClick={() => void handleApplyPin(null)}
                  className="studio-btn-secondary shrink-0"
                >
                  <PinOff className="h-3.5 w-3.5" />
                  {tr("Lösen", "Unpin")}
                </button>
              )}
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleSave(e)}
          className="studio-card min-w-0 space-y-5 p-5 sm:p-6 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3 dark:border-white/[0.08]">
            <h2 className="text-base font-bold text-stone-900 dark:text-white">
              {tr("Rahmen, Optik & Verhalten", "Frame, Finish & Behavior")}
            </h2>
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-red-600 hover:text-red-500 dark:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {tr("Rahmen entfernen", "Remove Frame")}
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Rahmenname", "Frame Name")}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="studio-input mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Kurz-Adresse (URL)", "Short Address (URL)")}
              </label>
              <input
                type="text"
                required
                pattern="[a-zA-Z0-9-]+"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="studio-input mt-1 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("paperlesspaper Modell", "paperlesspaper Model")}
              </label>
              <select
                value={model}
                onChange={(e) => handleModelChange(e.target.value as "epd13" | "epd7")}
                className="studio-input mt-1"
              >
                <option value="epd13">OpenPaper L (13.3" · 1200×1600)</option>
                <option value="epd7">OpenPaper 7 (7.3" · 800×480)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Ausrichtung", "Orientation")}
              </label>
              <select
                value={orientationMode}
                onChange={(e) =>
                  setOrientationMode(e.target.value as "portrait" | "landscape" | "auto")
                }
                className="studio-input mt-1"
              >
                <option value="portrait">{tr("Hochformat", "Portrait")}</option>
                <option value="landscape">{tr("Querformat", "Landscape")}</option>
                <option value="auto">{tr("Automatisch (Lagesensor)", "Automatic (Sensor)")}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Drehung im Querformat", "Landscape Rotation")}
              </label>
              <select
                value={landscapeRotation}
                onChange={(e) => setLandscapeRotation(Number(e.target.value) as 90 | 270)}
                className="studio-input mt-1"
              >
                <option value={90}>{tr("90° im Uhrzeigersinn", "90° Clockwise")}</option>
                <option value={270}>{tr("270° im Uhrzeigersinn", "270° Clockwise")}</option>
              </select>
            </div>

            <div>
              <label className="flex items-center justify-between text-xs font-semibold text-stone-700 dark:text-zinc-300">
                <span>{tr("Standard-Intervall (Sek.)", "Default Interval (sec)")}</span>
                <span className="font-mono text-[11px] font-medium text-stone-500 dark:text-zinc-400">
                  = {formatDurationSeconds(defaultIntervalSec, lang)}
                </span>
              </label>
              <input
                type="number"
                min={60}
                max={2592000}
                value={defaultIntervalSec}
                onChange={(e) => setDefaultIntervalSec(Number(e.target.value))}
                className="studio-input mt-1 font-mono tabular-nums"
              />
              <div className="mt-1.5 grid grid-cols-3 gap-1 sm:grid-cols-6">
                {intervalPresets.map((p) => (
                  <button
                    key={p.sec}
                    type="button"
                    onClick={() => setDefaultIntervalSec(p.sec)}
                    className={`rounded-lg px-1.5 py-1 text-[10.5px] font-semibold transition ${
                      defaultIntervalSec === p.sec
                        ? "bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                        : "bg-stone-100 text-stone-600 hover:bg-stone-200 dark:bg-white/[0.06] dark:text-zinc-300 dark:hover:bg-white/10"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="studio-subcard p-4">
            <FrameColorPicker model={model} value={frameColor} onChange={setFrameColor} />
          </div>

          <div className="studio-subcard space-y-4 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              {tr("Batterie-Sparmodus & Nachtruhe", "Battery Saver & Quiet Hours")}
            </h3>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  {tr("Batterietyp (AA / AAA)", "Battery Type")}
                </label>
                <select
                  value={batteryChemistry}
                  onChange={(e) => setBatteryChemistry(e.target.value as "nimh" | "alkaline")}
                  className="studio-input mt-1"
                >
                  <option value="nimh">{tr("NiMH Akkus (Eneloop)", "NiMH Rechargeable (Eneloop)")}</option>
                  <option value="alkaline">{tr("Alkaline Batterien", "Alkaline Batteries")}</option>
                </select>
              </div>
              <div>
                <label className="flex items-center justify-between text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  <span>{tr("Sparmodus ab (mV)", "Eco Threshold (mV)")}</span>
                  <span className="font-mono text-[11px] font-medium text-stone-500 dark:text-zinc-400">
                    {formatVoltageVolts(ecoVoltageMv, lang)}
                  </span>
                </label>
                <input
                  type="number"
                  min={4050}
                  max={5600}
                  step={50}
                  value={ecoVoltageMv}
                  onChange={(e) => setEcoVoltageMv(Number(e.target.value))}
                  className="studio-input mt-1 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  {tr("Intervall-Faktor", "Interval Multiplier")}
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  step={0.5}
                  value={ecoMultiplier}
                  onChange={(e) => setEcoMultiplier(Number(e.target.value))}
                  className="studio-input mt-1 font-mono tabular-nums"
                />
              </div>
            </div>

            <Switch
              checked={ecoModeEnabled}
              onChange={setEcoModeEnabled}
              label={tr("Sparmodus aktiv", "Eco Mode Enabled")}
              description={tr(
                `Verdoppelt bzw. streckt Pausen unter ${formatVoltageVolts(ecoVoltageMv, lang)} um Faktor ${ecoMultiplier}×.`,
                `Extends refresh intervals below ${formatVoltageVolts(ecoVoltageMv, lang)} by ${ecoMultiplier}×.`
              )}
            />

            <div className="border-t border-stone-200/80 pt-3 dark:border-white/[0.08]">
              <Switch
                checked={quietHoursEnabled}
                onChange={setQuietHoursEnabled}
                label={tr("Nachtruhe aktivieren", "Enable Quiet Hours")}
                description={tr(
                  "Überspringt geplante Abrufe in der Nacht komplett für maximale Akkulaufzeit.",
                  "Skips overnight scheduled refreshes completely to maximize battery life."
                )}
              />
              {quietHoursEnabled && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                      {tr("Start (24h)", "Start (24h)")}
                    </label>
                    <Time24Input
                      value={quietStart}
                      onChange={setQuietStart}
                      ariaLabel={tr("Nachtruhe Start", "Quiet hours start")}
                      placeholder="22:30"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                      {tr("Ende (24h)", "End (24h)")}
                    </label>
                    <Time24Input
                      value={quietEnd}
                      onChange={setQuietEnd}
                      ariaLabel={tr("Nachtruhe Ende", "Quiet hours end")}
                      placeholder="06:45"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="studio-subcard space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                {tr("Geräte-Einstellungen per WLAN", "Device Settings via Wi-Fi")}
              </h3>
              <code className="font-mono text-[11px] text-stone-400 dark:text-zinc-500">
                /d/{slug}/s.json
              </code>
            </div>
            <Switch
              checked={autoRotation}
              onChange={setAutoRotation}
              label={tr("Automatische Drehung (Lagesensor)", "Auto-Rotation (Sensor)")}
            />
            <Switch
              checked={motionWakeup}
              onChange={setMotionWakeup}
              label={tr("Bei Bewegung aktualisieren", "Refresh on Motion")}
              description={tr(
                "Aktualisiert den Rahmen bei Erschütterung (höherer Stromverbrauch).",
                "Wakes the frame on motion detection (higher battery drain)."
              )}
            />
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Aktion bei Gerätetaste (Button Wakeup)", "On-Device Button Action")}
              </label>
              <select
                value={buttonWakeupAction}
                onChange={(e) =>
                  setButtonWakeupAction(
                    e.target.value as "rotate-next" | "rerender" | "keep"
                  )
                }
                className="studio-input mt-1"
              >
                <option value="rotate-next">
                  {tr(
                    "Zur nächsten Anzeige wechseln (falls Rotation aktiv)",
                    "Advance to next screen (if rotation active)"
                  )}
                </option>
                <option value="rerender">
                  {tr("Aktuelle Anzeige sofort neu laden", "Force refresh current screen")}
                </option>
                <option value="keep">
                  {tr("Nur verbinden (Anzeige beibehalten)", "Check in only (keep current image)")}
                </option>
              </select>
            </div>
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  {tr("Zugangsschutz Benutzer (optional)", "Access Username (optional)")}
                </label>
                <input
                  type="text"
                  value={httpAuthUser}
                  onChange={(e) => setHttpAuthUser(e.target.value)}
                  placeholder={tr("Leer = offen im Heimnetz", "Empty = open on LAN")}
                  className="studio-input mt-1"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  {tr("Zugangsschutz Passwort", "Access Password")}{" "}
                  {device.hasHttpAuthPassword ? tr("(gesetzt)", "(set)") : ""}
                </label>
                <input
                  type="password"
                  value={httpAuthPassword}
                  onChange={(e) => setHttpAuthPassword(e.target.value)}
                  placeholder={device.hasHttpAuthPassword ? "••••••••" : tr("Passwort", "Password")}
                  className="studio-input mt-1"
                />
              </div>
            </div>
          </div>

          {saveMessage && (
            <div className="rounded-xl bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {saveMessage}
            </div>
          )}

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="studio-btn-primary">
              <Save className="h-4 w-4" />
              {saving
                ? tr("Speichere…", "Saving…")
                : tr("Einstellungen speichern", "Save Settings")}
            </button>
          </div>
        </form>
      </div>

      <div className="studio-card space-y-5 p-5 sm:p-6">
        <div>
          <h2 className="text-base font-bold text-stone-900 dark:text-white">
            {tr("Batterie- & Verbindungsverlauf", "Battery & Check-in History")}
          </h2>
          <p className="text-xs text-stone-500 dark:text-zinc-400">
            {tr(
              "Gemessene Batteriespannung vor dem WLAN-Aufbau und Antwortzeiten des Servers.",
              "Battery voltage measured before Wi-Fi radio activation and server response latency."
            )}
          </p>
        </div>

        <BatteryChart logs={telemetry} ecoVoltageMv={device.ecoVoltageMv} />

        {telemetry.length > 0 && (
          <>
            {/* Mobile Compact Cards */}
            <div className="space-y-2.5 md:hidden">
              {telemetry.slice(0, 20).map((t) => (
                <div key={t.id} className="studio-subcard space-y-1.5 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium tabular-nums text-stone-800 dark:text-zinc-200">
                      {new Date(t.timestamp).toLocaleString(lang === "en" ? "en-US" : "de-DE")}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        t.httpStatus === 304
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                      }`}
                    >
                      HTTP {t.httpStatus}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-600 dark:text-zinc-400">
                    <span className="font-mono font-bold text-stone-900 dark:text-zinc-100">
                      {t.voltageMv ? formatVoltageVolts(t.voltageMv, lang) : "—"}
                    </span>
                    <span className="font-mono">{t.rssi !== null ? `${t.rssi} dBm` : "—"}</span>
                    <span>{formatWakeupReason(t.wakeupReason, lang)}</span>
                    <span>
                      {tr("Pause:", "Next:")} {formatDurationSeconds(t.sleepSecondsSent, lang)}
                    </span>
                    <span className="font-mono">{t.responseMs} ms</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500 dark:border-white/[0.08] dark:text-zinc-400">
                    <th className="py-2 pr-4">{tr("Zeitpunkt", "Timestamp")}</th>
                    <th className="py-2 pr-4">{tr("Auslöser", "Trigger")}</th>
                    <th className="py-2 pr-4">{tr("Batterie", "Battery")}</th>
                    <th className="py-2 pr-4">{tr("WLAN", "Wi-Fi")}</th>
                    <th className="py-2 pr-4">HTTP</th>
                    <th className="py-2 pr-4">{tr("Nächste Pause", "Next Interval")}</th>
                    <th className="py-2">{tr("Antwortzeit", "Response")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-white/[0.06]">
                  {telemetry.slice(0, 20).map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 pr-4 font-medium text-stone-800 dark:text-zinc-200">
                        {new Date(t.timestamp).toLocaleString(lang === "en" ? "en-US" : "de-DE")}
                      </td>
                      <td className="py-2.5 pr-4 text-stone-600 dark:text-zinc-400">
                        {formatWakeupReason(t.wakeupReason, lang)}
                      </td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums">
                        {t.voltageMv ? formatVoltageVolts(t.voltageMv, lang) : "—"}
                      </td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums">
                        {t.rssi !== null ? `${t.rssi} dBm` : "—"}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono font-bold ${
                            t.httpStatus === 304
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                          }`}
                        >
                          {t.httpStatus}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4">{formatDurationSeconds(t.sleepSecondsSent, lang)}</td>
                      <td className="py-2.5 font-mono tabular-nums text-stone-500 dark:text-zinc-400">
                        {t.responseMs} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
