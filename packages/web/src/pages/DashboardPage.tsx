import React, { useState } from "react";
import {
  Battery,
  BatteryCharging,
  BatteryWarning,
  Check,
  Clock,
  Copy,
  Play,
  Plus,
  RefreshCw,
  Settings2,
  Wifi,
  X,
} from "lucide-react";
import type { DeviceDto, SystemInfoDto } from "@openpaper/shared";
import { api, formatDurationSeconds, formatRelativeTime } from "../api";
import { FrameMockup } from "../components/FrameMockup";
import { WakeupSimulatorModal } from "../components/WakeupSimulatorModal";

interface DashboardPageProps {
  devices: DeviceDto[];
  systemInfo: SystemInfoDto | null;
  onRefresh: () => Promise<void>;
  onOpenDevice: (deviceId: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  devices,
  systemInfo,
  onRefresh,
  onOpenDevice,
}) => {
  const [renderingId, setRenderingId] = useState<string | null>(null);
  const [simDevice, setSimDevice] = useState<DeviceDto | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // Add device form state
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newModel, setNewModel] = useState<"epd13" | "epd7">("epd13");
  const [newOrient, setNewOrient] = useState<"portrait" | "landscape" | "auto">("landscape");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const baseUrl =
    systemInfo?.publicBaseUrl && !systemInfo.publicBaseUrl.includes("localhost")
      ? systemInfo.publicBaseUrl
      : window.location.origin;

  const copyText = (text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedUrl(text);
    setTimeout(() => setCopiedUrl(null), 2000);
  };

  const handleForceRender = async (id: string) => {
    setRenderingId(id);
    try {
      await api.renderDevice(id);
      await onRefresh();
    } finally {
      setRenderingId(null);
    }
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
      await onRefresh();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Fehler beim Anlegen");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            Deine E-Paper Rahmen
          </h1>
          <p className="text-sm text-stone-500">
            Batterie-optimierte Vorschau, Live-Telemetrie und direkte Firmware-Endpunkte.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-stone-800"
        >
          <Plus className="h-4 w-4" />
          Neues Gerät hinzufügen
        </button>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {devices.map((dev) => {
          const imgUrl = `${baseUrl}/d/${dev.slug}/i.bmp`;
          const settingsUrl = `${baseUrl}/d/${dev.slug}/s.json`;
          const urlTooLong = imgUrl.length > 128 || settingsUrl.length > 128;

          const BatteryIcon =
            dev.battery.health === "low" ||
            dev.battery.health === "critical" ||
            dev.battery.health === "cutoff"
              ? BatteryWarning
              : dev.lastCharging
                ? BatteryCharging
                : Battery;

          const batteryBadgeClass =
            dev.battery.health === "critical" || dev.battery.health === "cutoff"
              ? "bg-red-100 text-red-800"
              : dev.battery.health === "low"
                ? "bg-amber-100 text-amber-800"
                : "bg-emerald-100 text-emerald-800";

          return (
            <div
              key={dev.id}
              className="flex flex-col gap-6 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:flex-row"
            >
              <FrameMockup
                device={dev}
                cacheBust={dev.renderCache?.renderedAt ?? dev.renderCache?.etag ?? 1}
                className="sm:w-[220px] sm:shrink-0"
              />

              <div className="flex flex-1 flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-bold text-stone-900">{dev.name}</h2>
                        <span className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-xs font-semibold text-stone-700">
                          /{dev.slug}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500">
                        Aktives Modul:{" "}
                        <strong className="text-stone-800">
                          {dev.activeModuleName ?? "Kein Modul zugewiesen"}
                        </strong>
                        {dev.pinnedModuleInstanceId && (
                          <span className="ml-2 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                            ANGEPINNT
                          </span>
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenDevice(dev.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      Details
                    </button>
                  </div>

                  {/* Battery & Telemetry Pills */}
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5">
                      <div className="flex items-center justify-between text-stone-500">
                        <span>Batterie ({dev.batteryChemistry.toUpperCase()})</span>
                        <BatteryIcon className="h-3.5 w-3.5" />
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="font-bold text-stone-900">
                          {dev.battery.voltageMv !== null
                            ? `${(dev.battery.voltageMv / 1000).toFixed(2)} V`
                            : "Keine Daten"}
                        </span>
                        {dev.battery.percent !== null && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${batteryBadgeClass}`}
                          >
                            {dev.battery.percent}%
                            {dev.battery.estimatedDaysRemaining !== null
                              ? ` · ~${dev.battery.estimatedDaysRemaining} T.`
                              : ""}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5">
                      <div className="flex items-center justify-between text-stone-500">
                        <span>WLAN & Letzter Kontakt</span>
                        <Wifi className="h-3.5 w-3.5" />
                      </div>
                      <div className="mt-1 font-bold text-stone-900">
                        {dev.lastRssi !== null ? `${dev.lastRssi} dBm` : "—"} ·{" "}
                        <span className="font-medium text-stone-600">
                          {formatRelativeTime(dev.lastSeenAt)}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5">
                      <div className="flex items-center justify-between text-stone-500">
                        <span>Tages-Budget</span>
                        <Clock className="h-3.5 w-3.5" />
                      </div>
                      <div className="mt-1 font-bold text-stone-900">
                        {dev.dailyWakeups}× / Tag{" "}
                        {dev.quietHoursEnabled && (
                          <span className="font-normal text-stone-500">
                            (Ruhe {dev.quietStart}–{dev.quietEnd})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5">
                      <div className="text-stone-500">Letzter Schlaf / Nächster Wakeup</div>
                      <div className="mt-1 font-bold text-stone-900">
                        {dev.lastSleepSeconds
                          ? formatDurationSeconds(dev.lastSleepSeconds)
                          : formatDurationSeconds(dev.defaultIntervalSec)}{" "}
                        ·{" "}
                        <span className="font-medium text-stone-600">
                          {formatRelativeTime(dev.nextExpectedWakeAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Firmware URLs */}
                  <div className="space-y-1.5 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-stone-700">
                        Firmware-URLs (max. 128 Zeichen)
                      </span>
                      {urlTooLong && (
                        <span className="font-bold text-red-600">
                          Achtung: URL &gt; 128 Zeichen!
                        </span>
                      )}
                    </div>
                    {[
                      { label: "Download-URL", val: imgUrl },
                      { label: "Settings-JSON", val: settingsUrl },
                    ].map((row) => (
                      <div key={row.label} className="flex items-center justify-between gap-2">
                        <span className="w-24 shrink-0 text-stone-500">{row.label}:</span>
                        <code className="flex-1 truncate rounded bg-white px-2 py-1 font-mono text-[11px] text-stone-800 ring-1 ring-stone-200">
                          {row.val}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyText(row.val)}
                          className="rounded-md p-1.5 text-stone-600 hover:bg-stone-200"
                          title="URL kopieren"
                        >
                          {copiedUrl === row.val ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={renderingId === dev.id}
                    onClick={() => void handleForceRender(dev.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${renderingId === dev.id ? "animate-spin" : ""}`}
                    />
                    {renderingId === dev.id ? "Rendere…" : "Jetzt neu rendern"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimDevice(dev)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Abruf simulieren
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {simDevice && (
        <WakeupSimulatorModal
          device={simDevice}
          onClose={() => setSimDevice(null)}
          onCompleted={() => void onRefresh()}
        />
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleCreateDevice(e)}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-black/10"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="text-lg font-bold text-stone-900">Neuen E-Paper Rahmen anlegen</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700">Name</label>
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
                  placeholder="z. B. Arbeitszimmer Querformat"
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  Kurzer URL-Slug (z. B. 2 oder buero)
                </label>
                <input
                  required
                  pattern="[a-zA-Z0-9-]+"
                  type="text"
                  value={newSlug}
                  onChange={(e) => setNewSlug(e.target.value)}
                  placeholder="2"
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700">Display</label>
                  <select
                    value={newModel}
                    onChange={(e) => setNewModel(e.target.value as "epd13" | "epd7")}
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="epd13">Open Paper L (13,3")</option>
                    <option value="epd7">Open Paper 7 (7,3")</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700">Ausrichtung</label>
                  <select
                    value={newOrient}
                    onChange={(e) =>
                      setNewOrient(e.target.value as "portrait" | "landscape" | "auto")
                    }
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="portrait">Hochformat</option>
                    <option value="landscape">Querformat</option>
                    <option value="auto">Auto (Sensor)</option>
                  </select>
                </div>
              </div>

              {createError && (
                <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                  {createError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  {creating ? "Lege an…" : "Anlegen"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
