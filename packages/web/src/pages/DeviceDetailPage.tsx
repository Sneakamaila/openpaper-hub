import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  Download,
  Pin,
  PinOff,
  Play,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import type { DeviceDto, ModuleInstanceDto, TelemetryLogDto } from "@openpaper/shared";
import { api, formatDurationSeconds } from "../api";
import { BatteryChart } from "../components/BatteryChart";
import { EInkPreview } from "../components/EInkPreview";
import { WakeupSimulatorModal } from "../components/WakeupSimulatorModal";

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
  const [telemetry, setTelemetry] = useState<TelemetryLogDto[]>([]);
  const [rendering, setRendering] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [showSim, setShowSim] = useState(false);

  // Form states
  const [name, setName] = useState(device.name);
  const [slug, setSlug] = useState(device.slug);
  const [model, setModel] = useState(device.model);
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    try {
      await api.updateDevice(device.id, {
        name,
        slug,
        model,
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
      setSaveMessage("Geräteeinstellungen gespeichert und neu gerendert.");
      await onUpdated();
    } catch (err) {
      setSaveMessage(err instanceof Error ? err.message : "Speichern fehlgeschlagen");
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
    if (!window.confirm(`Gerät "${device.name}" wirklich löschen?`)) return;
    await api.deleteDevice(device.id);
    await onUpdated();
    onBack();
  };

  const bust = encodeURIComponent(device.renderCache?.renderedAt ?? device.renderCache?.etag ?? "1");
  const orientation = device.renderCache?.orientation ?? (orientationMode === "landscape" ? "landscape" : "portrait");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Übersicht
          </button>
          <div>
            <h1 className="text-2xl font-bold text-stone-900">{device.name}</h1>
            <p className="text-xs text-stone-500">
              Slug: <code>/{device.slug}</code> · ETag:{" "}
              <code>{device.renderCache?.etag ?? "—"}</code> · Renderzeit:{" "}
              {device.renderCache?.renderDurationMs ?? "—"} ms
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleRender()}
            disabled={rendering}
            className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${rendering ? "animate-spin" : ""}`} />
            Jetzt neu rendern
          </button>
          <a
            href={`/api/devices/${device.id}/preview/image.bmp`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
          >
            <Download className="h-3.5 w-3.5" />
            4-Bit BMP laden
          </a>
          <button
            type="button"
            onClick={() => setShowSim(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
          >
            <Play className="h-3.5 w-3.5" />
            Abruf simulieren
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Preview Studio & Quick Pin */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-stone-900">Live-Display Vorschau</h2>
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
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-stone-900">Schnell-Pin (Zeitplan übersteuern)</h2>
            <p className="text-xs text-stone-500">
              Zeigt ein bestimmtes Modul sofort dauerhaft an, bis du den Pin wieder löst.
            </p>
            <div className="flex gap-2">
              <select
                value={pinId}
                onChange={(e) => setPinId(e.target.value)}
                className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="">— Zeitplan folgt Automatik —</option>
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
              >
                <Pin className="h-3.5 w-3.5" />
                Anpinnen
              </button>
              {device.pinnedModuleInstanceId && (
                <button
                  type="button"
                  onClick={() => void handleApplyPin(null)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <PinOff className="h-3.5 w-3.5" />
                  Lösen
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Device Settings Form */}
        <form
          onSubmit={(e) => void handleSave(e)}
          className="space-y-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm lg:col-span-7"
        >
          <div className="flex items-center justify-between border-b border-stone-200 pb-3">
            <h2 className="text-base font-bold text-stone-900">
              Hardware, Batterie & Remote-Einstellungen
            </h2>
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Gerät löschen
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700">Gerätename</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">URL-Slug</label>
              <input
                type="text"
                required
                pattern="[a-zA-Z0-9-]+"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">Display-Modell</label>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value as "epd13" | "epd7")}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="epd13">Open Paper L (13,3" · 1200×1600)</option>
                <option value="epd7">Open Paper 7 (7,3" · 800×480)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">Ausrichtung</label>
              <select
                value={orientationMode}
                onChange={(e) =>
                  setOrientationMode(e.target.value as "portrait" | "landscape" | "auto")
                }
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="portrait">Hochformat (1200×1600)</option>
                <option value="landscape">Querformat (1600×1200)</option>
                <option value="auto">Automatisch (via Lagesensor)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Querformat-Drehung (falls Querformat)
              </label>
              <select
                value={landscapeRotation}
                onChange={(e) => setLandscapeRotation(Number(e.target.value) as 90 | 270)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                <option value={90}>90° im Uhrzeigersinn</option>
                <option value={270}>270° im Uhrzeigersinn</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Standard-Intervall (Sekunden)
              </label>
              <input
                type="number"
                min={60}
                max={2592000}
                value={defaultIntervalSec}
                onChange={(e) => setDefaultIntervalSec(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600">
              Batterie-Intelligenz & Nachtruhe
            </h3>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700">Zelltyp (4×AA)</label>
                <select
                  value={batteryChemistry}
                  onChange={(e) => setBatteryChemistry(e.target.value as "nimh" | "alkaline")}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="nimh">NiMH Akkus (Eneloop)</option>
                  <option value="alkaline">Alkaline Batterien</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  Eco-Schwelle (mV)
                </label>
                <input
                  type="number"
                  min={4050}
                  max={5600}
                  step={50}
                  value={ecoVoltageMv}
                  onChange={(e) => setEcoVoltageMv(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  Eco-Faktor (Intervall ×)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  step={0.5}
                  value={ecoMultiplier}
                  onChange={(e) => setEcoMultiplier(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3 items-end">
              <label className="flex items-center gap-2 text-sm font-semibold text-stone-800">
                <input
                  type="checkbox"
                  checked={quietHoursEnabled}
                  onChange={(e) => setQuietHoursEnabled(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                Nachtruhe aktivieren
              </label>
              <div>
                <label className="block text-xs font-semibold text-stone-700">Start</label>
                <input
                  type="time"
                  value={quietStart}
                  onChange={(e) => setQuietStart(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">Ende</label>
                <input
                  type="time"
                  value={quietEnd}
                  onChange={(e) => setQuietEnd(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-stone-700">
              <input
                type="checkbox"
                checked={ecoModeEnabled}
                onChange={(e) => setEcoModeEnabled(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              Eco-Modus aktiv (streckt Schlafintervalle automatisch ab {ecoVoltageMv} mV)
            </label>
          </div>

          <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600">
              Remote-Settings JSON (/d/{slug}/s.json)
            </h3>
            <div className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2 text-sm font-medium text-stone-800">
                <input
                  type="checkbox"
                  checked={autoRotation}
                  onChange={(e) => setAutoRotation(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                Auto-Rotation (180°)
              </label>
              <label className="flex items-center gap-2 text-sm font-medium text-stone-800">
                <input
                  type="checkbox"
                  checked={motionWakeup}
                  onChange={(e) => setMotionWakeup(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                Bewegungs-Wakeup (verbraucht etwas mehr Akku)
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  HTTP Basic Auth Benutzer (optional)
                </label>
                <input
                  type="text"
                  value={httpAuthUser}
                  onChange={(e) => setHttpAuthUser(e.target.value)}
                  placeholder="Leer = offen im LAN"
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  HTTP Basic Auth Passwort {device.hasHttpAuthPassword ? "(gesetzt)" : ""}
                </label>
                <input
                  type="password"
                  value={httpAuthPassword}
                  onChange={(e) => setHttpAuthPassword(e.target.value)}
                  placeholder={device.hasHttpAuthPassword ? "••••••••" : "Passwort"}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>
            </div>
          </div>

          {saveMessage && (
            <div className="rounded-lg bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">
              {saveMessage}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Speichere…" : "Einstellungen speichern"}
            </button>
          </div>
        </form>
      </div>

      {/* Telemetry Chart & Log */}
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-5">
        <div>
          <h2 className="text-base font-bold text-stone-900">Batterie- & Telemetrie-Verlauf</h2>
          <p className="text-xs text-stone-500">
            Jeder Aufwachvorgang übermittelt Batteriespannung (vor WLAN-Aktivierung gemessen) und Signalstärke.
          </p>
        </div>

        <BatteryChart logs={telemetry} ecoVoltageMv={device.ecoVoltageMv} />

        {telemetry.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500">
                  <th className="py-2 pr-4">Zeitpunkt</th>
                  <th className="py-2 pr-4">Grund</th>
                  <th className="py-2 pr-4">Batterie</th>
                  <th className="py-2 pr-4">WLAN</th>
                  <th className="py-2 pr-4">HTTP</th>
                  <th className="py-2 pr-4">Nächster Schlaf</th>
                  <th className="py-2">Antwortzeit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {telemetry.slice(0, 20).map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 pr-4 font-medium text-stone-800">
                      {new Date(t.timestamp).toLocaleString("de-DE")}
                      {t.isSimulated && (
                        <span className="ml-1.5 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                          Sim
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-4">{t.wakeupReason ?? "—"}</td>
                    <td className="py-2 pr-4 font-mono">
                      {t.voltageMv ? `${(t.voltageMv / 1000).toFixed(2)} V` : "—"}
                    </td>
                    <td className="py-2 pr-4 font-mono">
                      {t.rssi !== null ? `${t.rssi} dBm` : "—"}
                    </td>
                    <td className="py-2 pr-4">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono font-bold ${
                          t.httpStatus === 304
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        {t.httpStatus}
                      </span>
                    </td>
                    <td className="py-2 pr-4">{formatDurationSeconds(t.sleepSecondsSent)}</td>
                    <td className="py-2 font-mono text-stone-500">{t.responseMs} ms</td>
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
