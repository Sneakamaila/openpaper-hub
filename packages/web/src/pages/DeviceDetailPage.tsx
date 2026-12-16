import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  Download,
  Frame,
  Layers,
  Pin,
  PinOff,
  Play,
  RefreshCw,
  Repeat,
  Save,
  SkipForward,
  Trash2,
} from "lucide-react";
import {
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
import { Switch } from "../components/ui";
import { WakeupSimulatorModal } from "../components/WakeupSimulatorModal";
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
  const [showSim, setShowSim] = useState(false);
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
  const [httpAuthUser, setHttpAuthUser] = useState(device.httpAuthUser);
  const [httpAuthPassword, setHttpAuthPassword] = useState("");
  const [pinId, setPinId] = useState(device.pinnedModuleInstanceId ?? "");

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
        httpAuthUser,
        ...(httpAuthPassword !== "" ? { httpAuthPassword } : {}),
      });
      setHttpAuthPassword("");
      setSaveMessage(
        tr(
          "Geräteeinstellungen gespeichert und neu gerendert.",
          "Frame settings saved and re-rendered."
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
        tr(`Rahmen "${device.name}" wirklich löschen?`, `Delete frame "${device.name}"?`)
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack} className="studio-btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            {tr("Übersicht", "Overview")}
          </button>
          <div>
            <h1 className="text-2xl font-bold text-stone-900 dark:text-white">{device.name}</h1>
            <p className="font-mono text-xs text-stone-500 dark:text-zinc-400">
              /{device.slug} · ETag {device.renderCache?.etag ?? "—"} ·{" "}
              {device.renderCache?.renderDurationMs ?? "—"} ms
            </p>
            {device.activeRotation && !device.pinnedModuleInstanceId && (
              <div className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                <Repeat className="h-3 w-3" />
                Rotation {device.activeRotation.currentIndex + 1}/
                {device.activeRotation.totalModules} · {tr("Nächstes:", "Next:")}{" "}
                {device.activeRotation.nextModuleName}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleRender()}
            disabled={rendering}
            className="studio-btn-primary"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${rendering ? "animate-spin" : ""}`} />
            {tr("Jetzt neu rendern", "Render Now")}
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
                : tr("Nächstes Motiv", "Next Module")}
            </button>
          )}
          <a
            href={`/api/devices/${device.id}/preview/image.bmp`}
            className="studio-btn-secondary"
          >
            <Download className="h-3.5 w-3.5" />
            {tr("4-Bit BMP laden", "Download 4-Bit BMP")}
          </a>
          <button
            type="button"
            onClick={() => setShowSim(true)}
            className="studio-btn-secondary"
          >
            <Play className="h-3.5 w-3.5" />
            {tr("Abruf simulieren", "Simulate Wakeup")}
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div className="studio-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-stone-900 dark:text-white">
                {tr("paperlesspaper Rahmen-Vorschau", "paperlesspaper Frame Preview")}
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
              <div className="gallery-stage flex flex-col items-center justify-center rounded-2xl border border-stone-200/80 p-6 dark:border-white/[0.08]">
                <FrameMockup
                  device={device}
                  size="hero"
                  modelOverride={model}
                  frameColorOverride={frameColor}
                  orientationOverride={
                    orientationMode === "auto" ? orientation : orientationMode
                  }
                  cacheBust={bust}
                />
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
              {tr("Schnell-Pin (Zeitplan übersteuern)", "Quick Pin (Override Schedule)")}
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              {tr(
                "Zeigt ein Modul sofort dauerhaft an, bis der Pin wieder gelöst wird.",
                "Continuously locks a chosen module onto this frame until unpinned."
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <select
                value={pinId}
                onChange={(e) => setPinId(e.target.value)}
                className="studio-input min-w-0 flex-1"
              >
                <option value="">
                  {tr("— Zeitplan folgt Automatik —", "— Follow active schedule —")}
                </option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.pluginId})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!pinId || rendering}
                onClick={() => void handleApplyPin(pinId || null)}
                className="studio-btn-primary"
              >
                <Pin className="h-3.5 w-3.5" />
                {tr("Anpinnen", "Pin")}
              </button>
              {device.pinnedModuleInstanceId && (
                <button
                  type="button"
                  onClick={() => void handleApplyPin(null)}
                  className="studio-btn-secondary"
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
          className="studio-card space-y-5 p-6 lg:col-span-7"
        >
          <div className="flex items-center justify-between border-b border-stone-200 pb-3 dark:border-white/[0.08]">
            <h2 className="text-base font-bold text-stone-900 dark:text-white">
              {tr("Hardware, Rahmenoptik & Remote-Einstellungen", "Hardware, Finish & Remote Settings")}
            </h2>
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-500 dark:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {tr("Gerät löschen", "Delete Frame")}
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Gerätename", "Frame Name")}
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
                URL-Slug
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
                <option value="auto">{tr("Automatisch (via Lagesensor)", "Automatic (Sensor)")}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Querformat-Drehung", "Landscape Rotation")}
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
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Standard-Intervall (Sekunden)", "Default Interval (Seconds)")}
              </label>
              <input
                type="number"
                min={60}
                max={2592000}
                value={defaultIntervalSec}
                onChange={(e) => setDefaultIntervalSec(Number(e.target.value))}
                className="studio-input mt-1"
              />
            </div>
          </div>

          <div className="studio-subcard p-4">
            <FrameColorPicker model={model} value={frameColor} onChange={setFrameColor} />
          </div>

          <div className="studio-subcard space-y-4 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              {tr("Batterie-Intelligenz & Nachtruhe", "Battery Intelligence & Quiet Hours")}
            </h3>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  {tr("Zelltyp (AA / AAA)", "Cell Chemistry")}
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
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  {tr("Eco-Schwelle (mV)", "Eco Threshold (mV)")}
                </label>
                <input
                  type="number"
                  min={4050}
                  max={5600}
                  step={50}
                  value={ecoVoltageMv}
                  onChange={(e) => setEcoVoltageMv(Number(e.target.value))}
                  className="studio-input mt-1"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  {tr("Eco-Faktor (Intervall ×)", "Eco Multiplier (Interval ×)")}
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  step={0.5}
                  value={ecoMultiplier}
                  onChange={(e) => setEcoMultiplier(Number(e.target.value))}
                  className="studio-input mt-1"
                />
              </div>
            </div>

            <Switch
              checked={ecoModeEnabled}
              onChange={setEcoModeEnabled}
              label={tr("Eco-Modus aktiv", "Eco Mode Enabled")}
              description={tr(
                `Streckt Schlafintervalle automatisch ab ${ecoVoltageMv} mV um Faktor ${ecoMultiplier}×.`,
                `Automatically extends sleep intervals below ${ecoVoltageMv} mV by ${ecoMultiplier}×.`
              )}
            />

            <div className="border-t border-stone-200/80 pt-3 dark:border-white/[0.08]">
              <Switch
                checked={quietHoursEnabled}
                onChange={setQuietHoursEnabled}
                label={tr("Nachtruhe aktivieren", "Enable Quiet Hours")}
                description={tr(
                  "Überspringt geplante Wakeups in der Nacht komplett für maximale Akkulaufzeit.",
                  "Skips overnight scheduled wakeups completely to maximize battery runtime."
                )}
              />
              {quietHoursEnabled && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                      {tr("Start", "Start")}
                    </label>
                    <input
                      type="time"
                      value={quietStart}
                      onChange={(e) => setQuietStart(e.target.value)}
                      className="studio-input mt-1"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                      {tr("Ende", "End")}
                    </label>
                    <input
                      type="time"
                      value={quietEnd}
                      onChange={(e) => setQuietEnd(e.target.value)}
                      className="studio-input mt-1"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="studio-subcard space-y-3 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              Remote-Settings JSON (/d/{slug}/s.json)
            </h3>
            <Switch
              checked={autoRotation}
              onChange={setAutoRotation}
              label={tr("Auto-Rotation (Lagesensor)", "Auto-Rotation (Sensor)")}
            />
            <Switch
              checked={motionWakeup}
              onChange={setMotionWakeup}
              label={tr("Bewegungs-Wakeup", "Motion Wakeup")}
              description={tr(
                "Weckt den Rahmen bei Bewegung (höherer Stromverbrauch).",
                "Wakes the frame on motion detection (higher battery drain)."
              )}
            />
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  {tr("HTTP Basic Auth Benutzer (optional)", "HTTP Basic Auth User (optional)")}
                </label>
                <input
                  type="text"
                  value={httpAuthUser}
                  onChange={(e) => setHttpAuthUser(e.target.value)}
                  placeholder={tr("Leer = offen im LAN", "Empty = open on LAN")}
                  className="studio-input mt-1"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  {tr("HTTP Basic Auth Passwort", "HTTP Basic Auth Password")}{" "}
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

      <div className="studio-card space-y-5 p-6">
        <div>
          <h2 className="text-base font-bold text-stone-900 dark:text-white">
            {tr("Batterie- & Telemetrie-Verlauf", "Battery & Telemetry History")}
          </h2>
          <p className="text-xs text-stone-500 dark:text-zinc-400">
            {tr(
              "Spannungswerte vor WLAN-Aktivierung und Antwortzeiten des Gateways.",
              "Voltage readings measured before Wi-Fi radio activation and gateway response latency."
            )}
          </p>
        </div>

        <BatteryChart logs={telemetry} ecoVoltageMv={device.ecoVoltageMv} />

        {telemetry.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500 dark:border-white/[0.08] dark:text-zinc-400">
                  <th className="py-2 pr-4">{tr("Zeitpunkt", "Timestamp")}</th>
                  <th className="py-2 pr-4">{tr("Grund", "Reason")}</th>
                  <th className="py-2 pr-4">{tr("Batterie", "Battery")}</th>
                  <th className="py-2 pr-4">{tr("WLAN", "Wi-Fi")}</th>
                  <th className="py-2 pr-4">HTTP</th>
                  <th className="py-2 pr-4">{tr("Nächster Schlaf", "Next Sleep")}</th>
                  <th className="py-2">{tr("Antwortzeit", "Response")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-white/[0.06]">
                {telemetry.slice(0, 20).map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 pr-4 font-medium text-stone-800 dark:text-zinc-200">
                      {new Date(t.timestamp).toLocaleString(lang === "en" ? "en-US" : "de-DE")}
                      {t.isSimulated && (
                        <span className="ml-1.5 rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                          Sim
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-stone-600 dark:text-zinc-400">
                      {t.wakeupReason ?? "—"}
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">
                      {t.voltageMv ? `${(t.voltageMv / 1000).toFixed(2)} V` : "—"}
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
        )}
      </div>

      {showSim && (
        <WakeupSimulatorModal
          device={device}
          onClose={() => setShowSim(false)}
          onCompleted={() => void onUpdated()}
        />
      )}
    </div>
  );
};
