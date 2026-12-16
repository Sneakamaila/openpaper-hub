import React, { useState } from "react";
import { Play, X } from "lucide-react";
import type { DeviceDto, SimulateWakeupResult } from "@openpaper/shared";
import { api, formatDurationSeconds } from "../api";
import { useI18n } from "../i18n";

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
  const { lang, tr } = useI18n();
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
      setError(
        err instanceof Error
          ? err.message
          : tr("Simulation fehlgeschlagen", "Simulation failed")
      );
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
              {tr("Virtuellen paperlesspaper Abruf simulieren", "Simulate paperlesspaper Frame Wakeup")}
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              {tr(
                "Testet einen echten ESP32-Wakeup gegen",
                "Tests a real ESP32 offline-firmware fetch against"
              )}{" "}
              <code>/d/{device.slug}/i.bmp</code>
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
                {tr("Batterie-Spannung (mV)", "Battery Voltage (mV)")}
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
                {tr("Wakeup-Grund", "Wakeup Reason")}
              </label>
              <select
                value={wakeupReason}
                onChange={(e) =>
                  setWakeupReason(e.target.value as "timer" | "button" | "motion" | "reset")
                }
                className="studio-input mt-1"
              >
                <option value="timer">{tr("timer (Zeitplan)", "timer (Schedule)")}</option>
                <option value="button">{tr("button (Reset-Taste)", "button (Reset button)")}</option>
                <option value="motion">{tr("motion (Bewegung)", "motion (Motion sensor)")}</option>
                <option value="reset">{tr("reset (Neustart)", "reset (Reboot)")}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("WLAN-RSSI (dBm)", "Wi-Fi RSSI (dBm)")}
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
                {tr("Orientierungs-Sensor (0–3)", "Orientation Sensor (0–3)")}
              </label>
              <select
                value={orientation}
                onChange={(e) => setOrientation(Number(e.target.value))}
                className="studio-input mt-1"
              >
                <option value={0}>{tr("0 (Nativ)", "0 (Native)")}</option>
                <option value={1}>{tr("1 (90° gedreht)", "1 (90° rotated)")}</option>
                <option value={2}>{tr("2 (180° gedreht)", "2 (180° rotated)")}</option>
                <option value={3}>{tr("3 (270° gedreht)", "3 (270° rotated)")}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
              {tr(
                "If-None-Match Header (optional für 304-Cache-Test)",
                "If-None-Match Header (optional for 304 cache test)"
              )}
            </label>
            <input
              type="text"
              value={ifNoneMatch}
              onChange={(e) => setIfNoneMatch(e.target.value)}
              placeholder={tr('z. B. "0123456789abcdef"', 'e.g. "0123456789abcdef"')}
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
              {loading
                ? tr("Simuliere…", "Simulating…")
                : tr("Abruf ausführen", "Run Wakeup Simulation")}
            </button>
            {result?.etag && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void runSim(true)}
                className="studio-btn-secondary"
              >
                {tr("Mit diesem ETag wiederholen (304 testen)", "Retry with this ETag (test 304)")}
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
                    ? tr("Not Modified (Batterie gespart!)", "Not Modified (Battery saved!)")
                    : tr("OK (Bild gesendet)", "OK (Image served)")}
                </span>
                <span className="font-mono text-stone-500 dark:text-zinc-400">
                  {result.responseMs} ms
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                <div>
                  <dt className="text-stone-500 dark:text-zinc-400">
                    {tr("Aktives Modul", "Active Module")}
                  </dt>
                  <dd className="font-semibold text-stone-900 dark:text-white">
                    {result.moduleName ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500 dark:text-zinc-400">
                    {tr("Payload-Größe", "Payload Size")}
                  </dt>
                  <dd className="font-mono font-semibold text-stone-900 dark:text-white">
                    {result.bodyBytes > 0
                      ? `${result.bodyBytes.toLocaleString(lang === "en" ? "en-US" : "de-DE")} Bytes`
                      : tr("0 Bytes (Cache-Hit)", "0 Bytes (Cache hit)")}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500 dark:text-zinc-400">
                    X-OpenPaper-Sleep-Seconds
                  </dt>
                  <dd className="font-semibold text-stone-900 dark:text-white">
                    {result.sleepSeconds} s ({formatDurationSeconds(result.sleepSeconds, lang)})
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500 dark:text-zinc-400">
                    {tr("Nächstes Aufwachen", "Next Wakeup")}
                  </dt>
                  <dd className="font-semibold text-stone-900 dark:text-white">
                    {new Date(result.nextWakeAt).toLocaleString(lang === "en" ? "en-US" : "de-DE")}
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
