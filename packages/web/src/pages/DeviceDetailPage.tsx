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
import { Switch } from "../components/ui";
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
            Übersicht
          </button>
          <div>
            <h1 className="text-2xl font-bold text-stone-900 dark:text-white">{device.name}</h1>
            <p className="font-mono text-xs text-stone-500 dark:text-zinc-400">
              /{device.slug} · ETag {device.renderCache?.etag ?? "—"} ·{" "}
              {device.renderCache?.renderDurationMs ?? "—"} ms
            </p>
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
            Jetzt neu rendern
          </button>
          <a
            href={`/api/devices/${device.id}/preview/image.bmp`}
            className="studio-btn-secondary"
          >
            <Download className="h-3.5 w-3.5" />
            4-Bit BMP laden
          </a>
          <button
            type="button"
            onClick={() => setShowSim(true)}
            className="studio-btn-secondary"
          >
            <Play className="h-3.5 w-3.5" />
            Abruf simulieren
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div className="studio-card p-5">
            <h2 className="mb-3 text-sm font-bold text-stone-900 dark:text-white">
              Live-Display Vorschau
            </h2>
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

          <div className="studio-card space-y-3 p-5">
            <h2 className="text-sm font-bold text-stone-900 dark:text-white">
              Schnell-Pin (Zeitplan übersteuern)
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Zeigt ein Modul sofort dauerhaft an, bis der Pin wieder gelöst wird.
            </p>
            <div className="flex flex-wrap gap-2">
              <select
                value={pinId}
                onChange={(e) => setPinId(e.target.value)}
                className="studio-input min-w-0 flex-1"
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
                className="studio-btn-primary"
              >
                <Pin className="h-3.5 w-3.5" />
                Anpinnen
              </button>
              {device.pinnedModuleInstanceId && (
                <button
                  type="button"
                  onClick={() => void handleApplyPin(null)}
                  className="studio-btn-secondary"
                >
                  <PinOff className="h-3.5 w-3.5" />
                  Lösen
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
              Hardware, Batterie & Remote-Einstellungen
            </h2>
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-500 dark:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Gerät löschen
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                Gerätename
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
                Display-Modell
              </label>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value as "epd13" | "epd7")}
                className="studio-input mt-1"
              >
                <option value="epd13">Open Paper L (13,3" · 1200×1600)</option>
                <option value="epd7">Open Paper 7 (7,3" · 800×480)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                Ausrichtung
              </label>
              <select
                value={orientationMode}
                onChange={(e) =>
                  setOrientationMode(e.target.value as "portrait" | "landscape" | "auto")
                }
                className="studio-input mt-1"
              >
                <option value="portrait">Hochformat (1200×1600)</option>
                <option value="landscape">Querformat (1600×1200)</option>
                <option value="auto">Automatisch (via Lagesensor)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                Querformat-Drehung
              </label>
              <select
                value={landscapeRotation}
                onChange={(e) => setLandscapeRotation(Number(e.target.value) as 90 | 270)}
                className="studio-input mt-1"
              >
                <option value={90}>90° im Uhrzeigersinn</option>
                <option value={270}>270° im Uhrzeigersinn</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                Standard-Intervall (Sekunden)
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

          <div className="studio-subcard space-y-4 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              Batterie-Intelligenz & Nachtruhe
            </h3>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  Zelltyp (4×AA)
                </label>
                <select
                  value={batteryChemistry}
                  onChange={(e) => setBatteryChemistry(e.target.value as "nimh" | "alkaline")}
                  className="studio-input mt-1"
                >
                  <option value="nimh">NiMH Akkus (Eneloop)</option>
                  <option value="alkaline">Alkaline Batterien</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  Eco-Schwelle (mV)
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
                  Eco-Faktor (Intervall ×)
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
              label="Eco-Modus aktiv"
              description={`Streckt Schlafintervalle automatisch ab ${ecoVoltageMv} mV um Faktor ${ecoMultiplier}×.`}
            />

            <div className="border-t border-stone-200/80 pt-3 dark:border-white/[0.08]">
              <Switch
                checked={quietHoursEnabled}
                onChange={setQuietHoursEnabled}
                label="Nachtruhe aktivieren"
                description="Überspringt geplante Wakeups in der Nacht komplett für maximale Akkulaufzeit."
              />
              {quietHoursEnabled && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                      Start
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
                      Ende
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
              label="Auto-Rotation (180°)"
            />
            <Switch
              checked={motionWakeup}
              onChange={setMotionWakeup}
              label="Bewegungs-Wakeup"
              description="Weckt den Rahmen bei Bewegung (höherer Stromverbrauch)."
            />
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  HTTP Basic Auth Benutzer (optional)
                </label>
                <input
                  type="text"
                  value={httpAuthUser}
                  onChange={(e) => setHttpAuthUser(e.target.value)}
                  placeholder="Leer = offen im LAN"
                  className="studio-input mt-1"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  HTTP Basic Auth Passwort {device.hasHttpAuthPassword ? "(gesetzt)" : ""}
                </label>
                <input
                  type="password"
                  value={httpAuthPassword}
                  onChange={(e) => setHttpAuthPassword(e.target.value)}
                  placeholder={device.hasHttpAuthPassword ? "••••••••" : "Passwort"}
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
              {saving ? "Speichere…" : "Einstellungen speichern"}
            </button>
          </div>
        </form>
      </div>

      <div className="studio-card space-y-5 p-6">
        <div>
          <h2 className="text-base font-bold text-stone-900 dark:text-white">
            Batterie- & Telemetrie-Verlauf
          </h2>
          <p className="text-xs text-stone-500 dark:text-zinc-400">
            Spannungswerte vor WLAN-Aktivierung und Antwortzeiten des Gateways.
          </p>
        </div>

        <BatteryChart logs={telemetry} ecoVoltageMv={device.ecoVoltageMv} />

        {telemetry.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500 dark:border-white/[0.08] dark:text-zinc-400">
                  <th className="py-2 pr-4">Zeitpunkt</th>
                  <th className="py-2 pr-4">Grund</th>
                  <th className="py-2 pr-4">Batterie</th>
                  <th className="py-2 pr-4">WLAN</th>
                  <th className="py-2 pr-4">HTTP</th>
                  <th className="py-2 pr-4">Nächster Schlaf</th>
                  <th className="py-2">Antwortzeit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-white/[0.06]">
                {telemetry.slice(0, 20).map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 pr-4 font-medium text-stone-800 dark:text-zinc-200">
                      {new Date(t.timestamp).toLocaleString("de-DE")}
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
                    <td className="py-2.5 pr-4">{formatDurationSeconds(t.sleepSecondsSent)}</td>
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
