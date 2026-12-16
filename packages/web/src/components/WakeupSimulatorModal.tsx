import React, { useState } from "react";
import { Play, X } from "lucide-react";
import type { DeviceDto, SimulateWakeupResult } from "@openpaper/shared";
import { api, formatDurationSeconds } from "../api";

interface WakeupSimulatorModalProps {
  device: DeviceDto;
  onClose: () => void;
  onCompleted?: () => void;
}

export const WakeupSimulatorModal: React.FC<WakeupSimulatorModalProps> = ({
  device,
  onClose,
  onCompleted,
}) => {
  const [voltageMv, setVoltageMv] = useState(device.lastVoltageMv ?? 5080);
  const [wakeupReason, setWakeupReason] = useState<"timer" | "button" | "motion" | "reset">(
    "timer"
  );
  const [rssi, setRssi] = useState(device.lastRssi ?? -62);
  const [orientation, setOrientation] = useState(device.lastOrientation ?? 0);
  const [ifNoneMatch, setIfNoneMatch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SimulateWakeupResult | null>(null);

  const runSim = async (usePreviousEtag = false) => {
    setLoading(true);
    setError(null);
    try {
      const tag = usePreviousEtag && result?.etag ? result.etag : ifNoneMatch.trim() || undefined;
      if (usePreviousEtag && result?.etag) {
        setIfNoneMatch(result.etag);
      }
      const res = await api.simulateWakeup(device.id, {
        voltageMv,
        wakeupReason,
        rssi,
        orientation,
        ifNoneMatch: tag,
      });
      setResult(res);
      onCompleted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation fehlgeschlagen");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="studio-card w-full max-w-xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4 dark:border-white/[0.08]">
          <div>
            <h2 className="text-base font-bold text-stone-900 dark:text-white">
              Virtuellen Frame-Abruf simulieren
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Testet einen echten ESP32-Wakeup gegen <code>/d/{device.slug}/i.bmp</code>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:text-zinc-400 dark:hover:bg-white/[0.08]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                Batterie-Spannung (mV)
              </label>
              <input
                type="number"
                min={3500}
                max={6400}
                step={50}
                value={voltageMv}
                onChange={(e) => setVoltageMv(Number(e.target.value))}
                className="studio-input mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                Wakeup-Grund
              </label>
              <select
                value={wakeupReason}
                onChange={(e) =>
                  setWakeupReason(e.target.value as "timer" | "button" | "motion" | "reset")
                }
                className="studio-input mt-1"
              >
                <option value="timer">timer (Zeitplan)</option>
                <option value="button">button (Reset-Taste)</option>
                <option value="motion">motion (Bewegung)</option>
                <option value="reset">reset (Neustart)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                WLAN-RSSI (dBm)
              </label>
              <input
                type="number"
                min={-110}
                max={-10}
                value={rssi}
                onChange={(e) => setRssi(Number(e.target.value))}
                className="studio-input mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                Orientierungs-Sensor (0–3)
              </label>
              <select
                value={orientation}
                onChange={(e) => setOrientation(Number(e.target.value))}
                className="studio-input mt-1"
              >
                <option value={0}>0 (Nativ)</option>
                <option value={1}>1 (90° gedreht)</option>
                <option value={2}>2 (180° gedreht)</option>
                <option value={3}>3 (270° gedreht)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
              If-None-Match Header (optional für 304-Cache-Test)
            </label>
            <input
              type="text"
              value={ifNoneMatch}
              onChange={(e) => setIfNoneMatch(e.target.value)}
              placeholder='z. B. "0123456789abcdef"'
              className="studio-input mt-1 font-mono text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void runSim(false)}
              className="studio-btn-primary"
            >
              <Play className="h-3.5 w-3.5" />
              {loading ? "Simuliere…" : "Abruf ausführen"}
            </button>
            {result?.etag && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void runSim(true)}
                className="studio-btn-secondary"
              >
                Mit diesem ETag wiederholen (304 testen)
              </button>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              {error}
            </div>
          )}

          {result && (
            <div className="studio-subcard space-y-3 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-bold ${
                    result.httpStatus === 304
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                  }`}
                >
                  HTTP {result.httpStatus}{" "}
                  {result.httpStatus === 304
                    ? "Not Modified (Batterie gespart!)"
                    : "OK (Bild gesendet)"}
                </span>
                <span className="font-mono text-stone-500 dark:text-zinc-400">
                  {result.responseMs} ms
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                <div>
                  <dt className="text-stone-500 dark:text-zinc-400">Aktives Modul</dt>
                  <dd className="font-semibold text-stone-900 dark:text-white">
                    {result.moduleName ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500 dark:text-zinc-400">Payload-Größe</dt>
                  <dd className="font-mono font-semibold text-stone-900 dark:text-white">
                    {result.bodyBytes > 0
                      ? `${result.bodyBytes.toLocaleString("de-DE")} Bytes`
                      : "0 Bytes (Cache-Hit)"}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500 dark:text-zinc-400">
                    X-OpenPaper-Sleep-Seconds
                  </dt>
                  <dd className="font-semibold text-stone-900 dark:text-white">
                    {result.sleepSeconds} s ({formatDurationSeconds(result.sleepSeconds)})
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500 dark:text-zinc-400">Nächstes Aufwachen</dt>
                  <dd className="font-semibold text-stone-900 dark:text-white">
                    {new Date(result.nextWakeAt).toLocaleString("de-DE")}
                  </dd>
                </div>
              </dl>

              <div className="rounded-xl bg-stone-950 p-3 font-mono text-[11px] text-zinc-200 ring-1 ring-white/10">
                {Object.entries(result.headers).map(([k, v]) => (
                  <div key={k} className="truncate">
                    <span className="text-zinc-500">{k}:</span> {v}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
