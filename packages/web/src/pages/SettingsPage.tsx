import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Globe,
  History,
  Info,
  RefreshCw,
  ScrollText,
  Search,
  Server,
} from "lucide-react";
import type {
  DeviceDto,
  SystemInfoDto,
  SystemLogEntryDto,
  SystemLogsResponseDto,
} from "@openpaper/shared";
import { api } from "../api";
import { CopyPill } from "../components/ui";
import { useI18n } from "../i18n";

interface SettingsPageProps {
  systemInfo: SystemInfoDto | null;
  devices: DeviceDto[];
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ systemInfo, devices }) => {
  const { lang, setLang, tr } = useI18n();
  const firstDevice = devices[0];

  const baseUrl =
    systemInfo?.publicBaseUrl && !systemInfo.publicBaseUrl.includes("localhost")
      ? systemInfo.publicBaseUrl
      : window.location.origin;

  const [logLevel, setLogLevel] = useState<string>("all");
  const [logCategory, setLogCategory] = useState<string>("all");
  const [logSearch, setLogSearch] = useState<string>("");
  const [logsData, setLogsData] = useState<SystemLogsResponseDto | null>(null);
  const [logsLoading, setLogsLoading] = useState<boolean>(true);

  const loadLogs = async (
    levelOverride = logLevel,
    categoryOverride = logCategory,
    searchOverride = logSearch
  ) => {
    setLogsLoading(true);
    try {
      const res = await api.getSystemLogs({
        level: levelOverride,
        category: categoryOverride,
        search: searchOverride,
        limit: 250,
      });
      setLogsData(res);
    } catch {
      // Keep UI responsive even if temporary reload occurs
    } finally {
      setLogsLoading(false);
    }
  };

  useEffect(() => {
    void loadLogs(logLevel, logCategory, logSearch);
  }, [logLevel, logCategory]);

  const counts = logsData?.counts ?? { total: 0, info: 0, warn: 0, error: 0 };
  const issueCount = counts.warn + counts.error;

  const renderLevelBadge = (level: SystemLogEntryDto["level"]) => {
    if (level === "error") {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-red-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700 dark:text-red-300">
          <AlertCircle className="h-3 w-3" />
          Error
        </span>
      );
    }
    if (level === "warn") {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-3 w-3" />
          Warn
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
        <Info className="h-3 w-3" />
        Info
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-white">
          {tr("System & paperlesspaper Setup", "System & paperlesspaper Setup")}
        </h1>
        <p className="text-sm text-stone-500 dark:text-zinc-400">
          {tr(
            "Spracheinstellungen, Unraid-Umgebung, Update-Changelog, 7-Tage-Systemprotokoll & Einrichtung für paperlesspaper OpenPaper L und 7.",
            "Language settings, Unraid runtime environment, release changelog, 7-day rolling system log & setup guide for paperlesspaper OpenPaper L and 7."
          )}
        </p>
      </div>

      {/* Row 1: Language + Runtime & Hardware Checklist */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="studio-card space-y-4 p-6">
          <div className="flex items-center gap-2">
            <Server className="h-5 w-5 text-stone-700 dark:text-zinc-300" />
            <h2 className="text-base font-bold text-stone-900 dark:text-white">
              {tr("Sprache, Unraid Server & Runtime", "Language, Unraid Server & Runtime")}
            </h2>
          </div>

          {/* Persistent DE / EN Switcher affecting both Dashboard UI and rendered plugins */}
          <div className="studio-subcard flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-stone-900 dark:text-white">
                <Globe className="h-3.5 w-3.5 text-blue-500" />
                {tr("Dashboard- & Modul-Sprache", "Dashboard & Module Language")}
              </div>
              <p className="mt-0.5 text-[11px] text-stone-500 dark:text-zinc-400">
                {tr(
                  "Steuert sowohl diese Weboberfläche als auch die Sprache aller gerenderten E-Ink Module.",
                  "Controls both this Web UI and the output language of all rendered E-Ink modules."
                )}
              </p>
            </div>
            <div className="inline-flex shrink-0 rounded-xl border border-stone-300 bg-white p-1 dark:border-white/10 dark:bg-[#0d1016]">
              {(
                [
                  { code: "de", label: "Deutsch" },
                  { code: "en", label: "English" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLang(opt.code)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    lang === opt.code
                      ? "bg-stone-900 text-white shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                      : "text-stone-600 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div className="studio-subcard p-3.5">
              <dt className="text-stone-500 dark:text-zinc-400">{tr("Version", "Version")}</dt>
              <dd className="mt-1 font-mono font-bold text-stone-900 dark:text-white">
                v{systemInfo?.version ?? "0.2.3"}
              </dd>
            </div>
            <div className="studio-subcard p-3.5">
              <dt className="text-stone-500 dark:text-zinc-400">{tr("Zeitzone", "Timezone")}</dt>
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
              <dt className="text-stone-500 dark:text-zinc-400">
                {tr("HTML-Renderer (Chromium)", "HTML Renderer (Chromium)")}
              </dt>
              <dd className="mt-1 font-semibold">
                {systemInfo?.chromeAvailable ? (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {tr("Aktiv", "Active")} ({systemInfo.chromePath})
                  </span>
                ) : (
                  <span className="text-red-500">{tr("Nicht gefunden", "Not found")}</span>
                )}
              </dd>
            </div>
            <div className="studio-subcard p-3.5">
              <dt className="text-stone-500 dark:text-zinc-400">
                {tr("Config-Pfad (/config)", "Config Path (/config)")}
              </dt>
              <dd className="mt-1 truncate font-mono text-stone-800 dark:text-zinc-200">
                {systemInfo?.configDir ?? "/config"}
              </dd>
            </div>
            <div className="studio-subcard p-3.5">
              <dt className="text-stone-500 dark:text-zinc-400">
                {tr("Foto-Pfad (/media)", "Media Path (/media)")}
              </dt>
              <dd className="mt-1 truncate font-mono text-stone-800 dark:text-zinc-200">
                {systemInfo?.mediaDir ?? "/media"}
              </dd>
            </div>
          </dl>
        </div>

        <div className="studio-card space-y-4 p-6">
          <h2 className="text-base font-bold text-stone-900 dark:text-white">
            {tr(
              "paperlesspaper OpenPaper verbinden (Offline-Firmware)",
              "Connect paperlesspaper OpenPaper (Offline Firmware)"
            )}
          </h2>

          <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:border-amber-400/25 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div>
              <strong>{tr("Vor dem ersten Umflashen:", "Before flashing:")}</strong>{" "}
              {tr("Sichere einmalig per USB-Kabel im", "Back up your device certificates via USB in the")}{" "}
              <a
                href="https://paperlesspaper.github.io/paperlesspaper-firmware-offline/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 font-semibold underline"
              >
                {tr("offiziellen paperlesspaper Web-Flasher", "official paperlesspaper Web Flasher")}
                <ExternalLink className="h-3 w-3" />
              </a>{" "}
              {tr(
                "(Firmware → USB-Kabel → Zertifikate sichern), damit du jederzeit zurück zur Hersteller-Cloud kannst.",
                "(Firmware -> USB Cable -> Backup Certificates) so you can revert to cloud mode anytime."
              )}
            </div>
          </div>

          <ol className="list-decimal space-y-2.5 pl-4 text-xs text-stone-700 dark:text-zinc-300">
            <li>
              {tr(
                "Offline-Firmware flashen (Chrome/Edge, Reset-Taste 1× drücken → Verbinden → Offline Firmware flashen).",
                "Flash Offline Firmware (Chrome/Edge, press Reset once -> Connect -> Flash Offline Firmware)."
              )}
            </li>
            <li>
              {tr(
                "Unter Gerät deine WLAN-Zugangsdaten eingeben (kompatibel mit OpenPaper L & OpenPaper 7).",
                "Enter your Wi-Fi credentials under Device (supports both OpenPaper L & OpenPaper 7)."
              )}
            </li>
            <li>
              {tr("Trage folgende URLs für", "Paste the endpoints below for")}{" "}
              <strong>{firstDevice?.name ?? "paperlesspaper OpenPaper L"}</strong>{" "}
              {tr("ein:", "into firmware settings:")}
            </li>
          </ol>

          {firstDevice && (
            <div className="studio-subcard space-y-2.5 p-3.5 text-xs">
              {[
                { label: tr("Download-URL", "Download URL"), url: `${baseUrl}/d/${firstDevice.slug}/i.bmp` },
                { label: tr("Settings-JSON-URL", "Settings JSON URL"), url: `${baseUrl}/d/${firstDevice.slug}/s.json` },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-2">
                  <span className="w-32 shrink-0 font-semibold text-stone-600 dark:text-zinc-400">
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
            {tr(
              "Nach dem Speichern steuerst du Zeitpläne, Intervalle, Nachtruhe und Motive komplett lokal in OpenPaper Hub — ganz ohne Bluetooth.",
              "Once saved, schedules, sleep intervals, quiet hours, and content are controlled 100% locally in OpenPaper Hub without Bluetooth."
            )}
          </p>
        </div>
      </div>

      {/* Row 2: User-Friendly Changelog (Last 3 Updates) */}
      <section className="studio-card space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-white">
                {tr("Changelog · Die letzten 3 Updates", "Changelog · Latest 3 Updates")}
              </h2>
              <p className="text-xs text-stone-500 dark:text-zinc-400">
                {tr(
                  "Verständliche Übersicht über neue Funktionen, Verbesserungen und Fehlerbehebungen.",
                  "Clear overview of recent features, improvements, and bug fixes."
                )}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-stone-100 px-3 py-1 font-mono text-xs font-semibold text-stone-700 dark:bg-white/[0.06] dark:text-zinc-300">
            {tr("Aktuell installiert:", "Installed:")} v{systemInfo?.version ?? "0.2.3"}
          </span>
        </div>

        {(() => {
          const releases = (systemInfo?.changelog ?? []).slice(0, 3);
          const featured = releases[0];
          const previous = releases.slice(1, 3);

          const renderHighlightRow = (hl: { tag: "new" | "improved" | "fix"; de: string; en: string }, i: number) => {
            const badgeClass =
              hl.tag === "new"
                ? "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                : hl.tag === "improved"
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-amber-500/15 text-amber-800 dark:text-amber-300";
            const tagLabel =
              hl.tag === "new"
                ? tr("Neu", "New")
                : hl.tag === "improved"
                  ? tr("Optimiert", "Improved")
                  : "Fix";
            return (
              <li key={i} className="grid grid-cols-[72px_1fr] items-start gap-2.5 text-xs leading-relaxed">
                <span
                  className={`mt-0.5 inline-flex justify-center rounded-md px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide ${badgeClass}`}
                >
                  {tagLabel}
                </span>
                <span className="text-stone-700 dark:text-zinc-300">{hl[lang]}</span>
              </li>
            );
          };

          const renderReleaseHeader = (
            release: (typeof releases)[number],
            isCurrent: boolean
          ) => (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-stone-900 px-2.5 py-0.5 font-mono text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">
                    {release.version}
                  </span>
                  {isCurrent && (
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                      {tr("Aktuell", "Current")}
                    </span>
                  )}
                </div>
                <span className="font-mono text-[11px] text-stone-500 dark:text-zinc-400">
                  {release.date}
                </span>
              </div>
              <h3 className="text-sm font-bold leading-snug text-stone-900 dark:text-white">
                {release.title[lang]}
              </h3>
              <p className="text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
                {release.summary[lang]}
              </p>
            </div>
          );

          return (
            <div className="space-y-4">
              {featured && (
                <article className="studio-subcard space-y-3.5 p-5 ring-1 ring-blue-500/35 dark:ring-blue-400/30">
                  {renderReleaseHeader(featured, true)}
                  <ul className="grid gap-3 border-t border-stone-200/80 pt-3.5 md:grid-cols-2 dark:border-white/[0.06]">
                    {featured.highlights.map(renderHighlightRow)}
                  </ul>
                </article>
              )}

              {previous.length > 0 && (
                <div className="grid gap-4 md:grid-cols-2">
                  {previous.map((release) => (
                    <article
                      key={release.version}
                      className="studio-subcard flex flex-col justify-start gap-3 p-5"
                    >
                      {renderReleaseHeader(release, false)}
                      <ul className="space-y-2.5 border-t border-stone-200/80 pt-3 dark:border-white/[0.06]">
                        {release.highlights.map(renderHighlightRow)}
                      </ul>
                    </article>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </section>

      {/* Row 3: 7-Day Rolling System Log */}
      <section className="studio-card space-y-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <ScrollText className="h-5 w-5 text-stone-700 dark:text-zinc-300" />
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-white">
                {tr("7-Tage Systemlog & Diagnose", "7-Day System Log & Diagnostics")}
              </h2>
              <p className="text-xs text-stone-500 dark:text-zinc-400">
                {tr(
                  "Protokolliert fortlaufend Gateways, Render-Jobs, Syncs, Fehler und niedrige Batteriespannungen (automatische Bereinigung nach 7 Tagen).",
                  "Continuously logs gateway fetches, render timings, syncs, errors, and low-battery warnings with automatic 7-day retention."
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={logsLoading}
            onClick={() => void loadLogs(logLevel, logCategory, logSearch)}
            className="studio-btn-secondary"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${logsLoading ? "animate-spin" : ""}`} />
            {tr("Aktualisieren", "Refresh")}
          </button>
        </div>

        {/* Health Status Strip + Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200/80 bg-stone-50/70 p-3 dark:border-white/[0.06] dark:bg-[#161a23]">
          <div className="flex flex-wrap items-center gap-2">
            {issueCount === 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {tr("Keine Unregelmäßigkeiten (7 Tage)", "No irregularities (7 days)")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                {counts.error} {tr("Fehler", "Errors")} · {counts.warn}{" "}
                {tr("Warnungen", "Warnings")}
              </span>
            )}

            <div className="inline-flex flex-wrap gap-1">
              {(
                [
                  { id: "all", label: `${tr("Alle", "All")} (${counts.total})` },
                  {
                    id: "issues",
                    label: `${tr("Auffälligkeiten", "Issues")} (${issueCount})`,
                  },
                  { id: "error", label: `${tr("Fehler", "Errors")} (${counts.error})` },
                  { id: "warn", label: `${tr("Warnungen", "Warnings")} (${counts.warn})` },
                  { id: "info", label: `Info (${counts.info})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLogLevel(f.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    logLevel === f.id
                      ? "bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100 dark:bg-white/[0.04] dark:text-zinc-300 dark:ring-white/10 dark:hover:bg-white/10"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={logCategory}
              onChange={(e) => setLogCategory(e.target.value)}
              aria-label={tr("Kategorie filtern", "Filter category")}
              className="studio-input !w-auto !py-1.5 text-xs"
            >
              <option value="all">{tr("Alle Kategorien", "All categories")}</option>
              <option value="gateway">gateway</option>
              <option value="render">render</option>
              <option value="worker">worker</option>
              <option value="device">device</option>
              <option value="module">module</option>
              <option value="schedule">schedule</option>
              <option value="system">system</option>
            </select>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadLogs(logLevel, logCategory, logSearch);
              }}
              className="relative flex items-center gap-1"
            >
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-stone-400" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder={tr("Suchen…", "Search logs…")}
                className="studio-input !w-44 !py-1.5 !pl-8 text-xs"
              />
            </form>
          </div>
        </div>

        {/* Log Entries Table */}
        {!logsData || logsData.entries.length === 0 ? (
          <div className="studio-subcard p-8 text-center text-xs text-stone-500 dark:text-zinc-400">
            {tr(
              "Keine passenden Einträge im 7-Tage-Protokoll.",
              "No matching entries in the 7-day system log."
            )}
          </div>
        ) : (
          <div className="max-h-[420px] overflow-auto rounded-xl border border-stone-200/80 dark:border-white/[0.08]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-stone-200 bg-stone-100/95 text-[11px] uppercase tracking-wider text-stone-600 backdrop-blur dark:border-white/[0.08] dark:bg-[#161a23]/95 dark:text-zinc-400">
                <tr>
                  <th className="px-3.5 py-2.5">{tr("Zeitpunkt", "Timestamp")}</th>
                  <th className="px-3.5 py-2.5">{tr("Status", "Level")}</th>
                  <th className="px-3.5 py-2.5">{tr("Bereich", "Category")}</th>
                  <th className="px-3.5 py-2.5">{tr("Ereignis", "Message")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 bg-white dark:divide-white/[0.05] dark:bg-[#0f131a]">
                {logsData.entries.map((entry) => (
                  <tr
                    key={entry.id}
                    className={
                      entry.level === "error"
                        ? "bg-red-500/[0.04]"
                        : entry.level === "warn"
                          ? "bg-amber-500/[0.04]"
                          : ""
                    }
                  >
                    <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[11px] tabular-nums text-stone-500 dark:text-zinc-400">
                      {new Date(entry.timestamp).toLocaleString(lang === "en" ? "en-US" : "de-DE")}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2">{renderLevelBadge(entry.level)}</td>
                    <td className="whitespace-nowrap px-3.5 py-2">
                      <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-700 dark:bg-white/[0.06] dark:text-zinc-300">
                        {entry.category}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-stone-800 dark:text-zinc-200">
                      <div className="font-medium">{entry.message}</div>
                      {entry.details && Object.keys(entry.details).length > 0 && (
                        <div className="mt-0.5 font-mono text-[10px] text-stone-500 dark:text-zinc-400">
                          {Object.entries(entry.details)
                            .filter(([, v]) => v !== null && v !== undefined && v !== false)
                            .map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
                            .join(" · ")}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
