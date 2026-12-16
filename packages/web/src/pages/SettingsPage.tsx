import React, { useState } from "react";
import { AlertTriangle, Check, Copy, ExternalLink, Server } from "lucide-react";
import type { DeviceDto, SystemInfoDto } from "@openpaper/shared";

interface SettingsPageProps {
  systemInfo: SystemInfoDto | null;
  devices: DeviceDto[];
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ systemInfo, devices }) => {
  const [copied, setCopied] = useState<string | null>(null);
  const firstDevice = devices[0];

  const baseUrl =
    systemInfo?.publicBaseUrl && !systemInfo.publicBaseUrl.includes("localhost")
      ? systemInfo.publicBaseUrl
      : window.location.origin;

  const copy = (val: string) => {
    void navigator.clipboard.writeText(val);
    setCopied(val);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">
          System & Open Paper L Einrichtung
        </h1>
        <p className="text-sm text-stone-500">
          Unraid-Umgebung, Render-Engine-Status und Schritt-für-Schritt-Anleitung für die Offline-Firmware.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Server className="h-5 w-5 text-stone-700" />
            <h2 className="text-base font-bold text-stone-900">Unraid Server & Runtime</h2>
          </div>

          <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-xl bg-stone-50 p-3">
              <dt className="text-stone-500">Version</dt>
              <dd className="mt-1 font-mono font-bold text-stone-900">
                v{systemInfo?.version ?? "0.1.0"}
              </dd>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <dt className="text-stone-500">Zeitzone</dt>
              <dd className="mt-1 font-mono font-bold text-stone-900">
                {systemInfo?.timezone ?? "Europe/Berlin"}
              </dd>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <dt className="text-stone-500">Public Base URL</dt>
              <dd className="mt-1 truncate font-mono font-bold text-stone-900">
                {systemInfo?.publicBaseUrl ?? baseUrl}
              </dd>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <dt className="text-stone-500">HTML-Renderer (Chromium)</dt>
              <dd className="mt-1 font-semibold">
                {systemInfo?.chromeAvailable ? (
                  <span className="text-emerald-700">Aktiv ({systemInfo.chromePath})</span>
                ) : (
                  <span className="text-red-600">Nicht gefunden</span>
                )}
              </dd>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <dt className="text-stone-500">Config-Pfad (/config)</dt>
              <dd className="mt-1 truncate font-mono text-stone-800">
                {systemInfo?.configDir ?? "/config"}
              </dd>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <dt className="text-stone-500">Foto-Pfad (/media)</dt>
              <dd className="mt-1 truncate font-mono text-stone-800">
                {systemInfo?.mediaDir ?? "/media"}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-stone-900">
            Open Paper L verbinden (Checkliste)
          </h2>

          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <strong>Vor dem ersten Umflashen:</strong> Sichere einmalig per USB-Kabel im{" "}
              <a
                href="https://paperlesspaper.github.io/paperlesspaper-firmware-offline/"
                target="_blank"
                rel="noreferrer"
                className="underline font-semibold inline-flex items-center gap-0.5"
              >
                offiziellen Web-Flasher
                <ExternalLink className="h-3 w-3" />
              </a>{" "}
              deine Geräte-Zertifikate (<em>Firmware → USB-Kabel → Zertifikate sichern</em>), damit du jederzeit zurück zur Cloud kannst.
            </div>
          </div>

          <ol className="list-decimal space-y-2.5 pl-4 text-xs text-stone-700">
            <li>
              Offline-Firmware flashen (Chrome/Edge, Reset-Taste 1× drücken → Verbinden → Offline Firmware flashen).
            </li>
            <li>
              Unter <strong>Gerät</strong> deine WLAN-Zugangsdaten eingeben. Falls du NiMH-Akkus (z. B. Eneloop) nutzt, lasse den Lademodus entsprechend deinen Batterien korrekt eingestellt (Standard: Aus).
            </li>
            <li>
              Trage folgende URLs für <strong>{firstDevice?.name ?? "Open Paper L"}</strong> ein:
            </li>
          </ol>

          {firstDevice && (
            <div className="space-y-2 rounded-xl bg-stone-50 p-3 text-xs">
              {[
                { label: "Download-URL", url: `${baseUrl}/d/${firstDevice.slug}/i.bmp` },
                { label: "Settings-JSON-URL", url: `${baseUrl}/d/${firstDevice.slug}/s.json` },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-2">
                  <span className="w-32 shrink-0 font-semibold text-stone-600">{item.label}:</span>
                  <code className="flex-1 truncate rounded bg-white px-2 py-1 font-mono text-[11px] ring-1 ring-stone-200">
                    {item.url}
                  </code>
                  <button
                    type="button"
                    onClick={() => copy(item.url)}
                    className="rounded p-1 hover:bg-stone-200"
                  >
                    {copied === item.url ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}

          <p className="text-xs text-stone-500">
            Nach dem Speichern steuerst du Intervalle, Nachtruhe, Orientierung und Motive komplett aus OpenPaper Hub — ganz ohne Bluetooth!
          </p>
        </div>
      </div>
    </div>
  );
};
