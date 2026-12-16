import React from "react";
import { AlertTriangle, ExternalLink, Server } from "lucide-react";
import type { DeviceDto, SystemInfoDto } from "@openpaper/shared";
import { CopyPill } from "../components/ui";

interface SettingsPageProps {
  systemInfo: SystemInfoDto | null;
  devices: DeviceDto[];
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ systemInfo, devices }) => {
  const firstDevice = devices[0];

  const baseUrl =
    systemInfo?.publicBaseUrl && !systemInfo.publicBaseUrl.includes("localhost")
      ? systemInfo.publicBaseUrl
      : window.location.origin;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-white">
          System & Open Paper L Einrichtung
        </h1>
        <p className="text-sm text-stone-500 dark:text-zinc-400">
          Unraid-Umgebung, Render-Engine-Status und Checkliste für die Offline-Firmware.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="studio-card space-y-4 p-6">
          <div className="flex items-center gap-2">
            <Server className="h-5 w-5 text-stone-700 dark:text-zinc-300" />
            <h2 className="text-base font-bold text-stone-900 dark:text-white">
              Unraid Server & Runtime
            </h2>
          </div>

          <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div className="studio-subcard p-3.5">
              <dt className="text-stone-500 dark:text-zinc-400">Version</dt>
              <dd className="mt-1 font-mono font-bold text-stone-900 dark:text-white">
                v{systemInfo?.version ?? "0.1.0"}
              </dd>
            </div>
            <div className="studio-subcard p-3.5">
              <dt className="text-stone-500 dark:text-zinc-400">Zeitzone</dt>
              <dd className="mt-1 font-mono font-bold text-stone-900 dark:text-white">
                {systemInfo?.timezone ?? "Europe/Berlin"}
              </dd>
            </div>
            <div className="studio-subcard p-3.5">
              <dt className="text-stone-500 dark:text-zinc-400">Public Base URL</dt>
              <dd className="mt-1 truncate font-mono font-bold text-stone-900 dark:text-white">
                {systemInfo?.publicBaseUrl ?? baseUrl}
              </dd>
            </div>
            <div className="studio-subcard p-3.5">
              <dt className="text-stone-500 dark:text-zinc-400">HTML-Renderer (Chromium)</dt>
              <dd className="mt-1 font-semibold">
                {systemInfo?.chromeAvailable ? (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Aktiv ({systemInfo.chromePath})
                  </span>
                ) : (
                  <span className="text-red-500">Nicht gefunden</span>
                )}
              </dd>
            </div>
            <div className="studio-subcard p-3.5">
              <dt className="text-stone-500 dark:text-zinc-400">Config-Pfad (/config)</dt>
              <dd className="mt-1 truncate font-mono text-stone-800 dark:text-zinc-200">
                {systemInfo?.configDir ?? "/config"}
              </dd>
            </div>
            <div className="studio-subcard p-3.5">
              <dt className="text-stone-500 dark:text-zinc-400">Foto-Pfad (/media)</dt>
              <dd className="mt-1 truncate font-mono text-stone-800 dark:text-zinc-200">
                {systemInfo?.mediaDir ?? "/media"}
              </dd>
            </div>
          </dl>
        </div>

        <div className="studio-card space-y-4 p-6">
          <h2 className="text-base font-bold text-stone-900 dark:text-white">
            Open Paper L verbinden (Checkliste)
          </h2>

          <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:border-amber-400/25 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div>
              <strong>Vor dem ersten Umflashen:</strong> Sichere einmalig per USB-Kabel im{" "}
              <a
                href="https://paperlesspaper.github.io/paperlesspaper-firmware-offline/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 font-semibold underline"
              >
                offiziellen Web-Flasher
                <ExternalLink className="h-3 w-3" />
              </a>{" "}
              deine Geräte-Zertifikate (<em>Firmware → USB-Kabel → Zertifikate sichern</em>), damit du jederzeit zurück zur Cloud kannst.
            </div>
          </div>

          <ol className="list-decimal space-y-2.5 pl-4 text-xs text-stone-700 dark:text-zinc-300">
            <li>
              Offline-Firmware flashen (Chrome/Edge, Reset-Taste 1× drücken → Verbinden → Offline Firmware flashen).
            </li>
            <li>
              Unter <strong>Gerät</strong> deine WLAN-Zugangsdaten eingeben.
            </li>
            <li>
              Trage folgende URLs für <strong>{firstDevice?.name ?? "Open Paper L"}</strong> ein:
            </li>
          </ol>

          {firstDevice && (
            <div className="studio-subcard space-y-2.5 p-3.5 text-xs">
              {[
                { label: "Download-URL", url: `${baseUrl}/d/${firstDevice.slug}/i.bmp` },
                { label: "Settings-JSON-URL", url: `${baseUrl}/d/${firstDevice.slug}/s.json` },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-2">
                  <span className="w-28 shrink-0 font-semibold text-stone-600 dark:text-zinc-400">
                    {item.label}
                  </span>
                  <code className="min-w-0 flex-1 truncate rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 font-mono text-[11px] dark:border-white/[0.08] dark:bg-[#0b0e14] dark:text-zinc-200">
                    {item.url}
                  </code>
                  <CopyPill value={item.url} label={item.label} />
                </div>
              ))}
            </div>
          )}

          <p className="text-xs text-stone-500 dark:text-zinc-400">
            Nach dem Speichern steuerst du Zeitpläne, Intervalle, Nachtruhe und Motive komplett in OpenPaper Hub — ganz ohne Bluetooth!
          </p>
        </div>
      </div>
    </div>
  );
};
