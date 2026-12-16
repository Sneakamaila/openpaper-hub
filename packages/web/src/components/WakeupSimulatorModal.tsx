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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl ring-1 ring-black/10">
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-stone-900">
              Virtuellen Frame-Abruf simulieren
            </h2>
            <p className="text-xs text-stone-500">
              Simuliert einen echten ESP32-Wakeup gegen <code>/d/{device.slug}/i.bmp</code>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Batterie-Spannung (mV)
              </label>
              <input
                type="number"
                min={3500}
                max={6400}
                step={50}
                value={voltageMv}
                onChange={(e) => setVoltageMv(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">Wakeup-Grund</label>
              <select
                value={wakeupReason}
                onChange={(e) =>
                  setWakeupReason(e.target.value as "timer" | "button" | "motion" | "reset")
                }
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="timer">timer (Zeitplan)</option>
                <option value="button">button (Reset-Taste)</option>
                <option value="motion">motion (Bewegung)</option>
                <option value="reset">reset (Neustart)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">WLAN-RSSI (dBm)</label>
              <input
                type="number"
                min={-110}
                max={-10}
                value={rssi}
                onChange={(e) => setRssi(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Orientierungs-Sensor (0–3)
              </label>
              <select
                value={orientation}
                onChange={(e) => setOrientation(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                <option value={0}>0 (Nativ)</option>
                <option value={1}>1 (90° gedreht)</option>
                <option value={2}>2 (180° gedreht)</option>
                <option value={3}>3 (270° gedreht)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700">
              If-None-Match Header (optional für 304-Cache-Test)
            </label>
            <input
              type="text"
              value={ifNoneMatch}
              onChange={(e) => setIfNoneMatch(e.target.value)}
              placeholder='z. B. "0123456789abcdef"'
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void runSim(false)}
              className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {loading ? "Simuliere…" : "Abruf ausführen"}
            </button>
            {result?.etag && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void runSim(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50"
              >
                Mit diesem ETag wiederholen (304 testen)
              </button>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {result && (
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-bold ${
                    result.httpStatus === 304
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-blue-100 text-blue-800"
                  }`}
                >
                  HTTP {result.httpStatus}{" "}
                  {result.httpStatus === 304 ? "Not Modified (Batterie gespart!)" : "OK (Bild gesendet)"}
                </span>
                <span className="font-mono text-stone-600">{result.responseMs} ms</span>
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
                <div>
                  <dt className="text-stone-500">Aktives Modul</dt>
                  <dd className="font-semibold text-stone-900">{result.moduleName ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-stone-500">Payload-Größe</dt>
                  <dd className="font-mono font-semibold text-stone-900">
                    {result.bodyBytes > 0
                      ? `${result.bodyBytes.toLocaleString("de-DE")} Bytes`
                      : "0 Bytes (Cache-Hit)"}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500">X-OpenPaper-Sleep-Seconds</dt>
                  <dd className="font-semibold text-stone-900">
                    {result.sleepSeconds} s ({formatDurationSeconds(result.sleepSeconds)})
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500">Nächstes Aufwachen</dt>
                  <dd className="font-semibold text-stone-900">
                    {new Date(result.nextWakeAt).toLocaleString("de-DE")}
                  </dd>
                </div>
              </dl>

              <div className="mt-3 rounded-lg bg-stone-900 p-3 font-mono text-[11px] text-stone-100">
                {Object.entries(result.headers).map(([k, v]) => (
                  <div key={k}>
                    <span className="text-stone-400">{k}:</span> {v}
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
