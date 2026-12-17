import React, { useEffect, useState } from "react";
import { CalendarClock, Globe, Layers, LayoutGrid, Moon, Settings, Sun } from "lucide-react";
import { APP_VERSION, type AppLanguage, type DeviceDto, type ModuleInstanceDto, type SystemInfoDto } from "@openpaper/shared";
import { api } from "./api";
import { BrandEmblem } from "./components/ui";
import { I18nProvider } from "./i18n";
import { DashboardPage } from "./pages/DashboardPage";
import { DeviceDetailPage } from "./pages/DeviceDetailPage";
import { ModulesPage } from "./pages/ModulesPage";
import { SchedulesPage } from "./pages/SchedulesPage";
import { SettingsPage } from "./pages/SettingsPage";

type TabId = "dashboard" | "modules" | "schedules" | "settings";

export const App: React.FC = () => {
  const [tab, setTab] = useState<TabId>("dashboard");
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [devices, setDevices] = useState<DeviceDto[]>([]);
  const [modules, setModules] = useState<ModuleInstanceDto[]>([]);
  const [systemInfo, setSystemInfo] = useState<SystemInfoDto | null>(null);
  const [lang, setLang] = useState<AppLanguage>("de");
  const [switchingLang, setSwitchingLang] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    const saved = localStorage.getItem("openpaper-theme");
    return saved === "light" ? "light" : "dark";
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("openpaper-theme", theme);
  }, [theme]);

  const loadAll = async (langOverride?: AppLanguage) => {
    try {
      const [devs, mods, sys] = await Promise.all([
        api.listDevices(),
        api.listModules(),
        api.getSystemInfo(langOverride),
      ]);
      setDevices(devs);
      setModules(mods);
      setSystemInfo(sys);
      setLang(langOverride ?? sys.language ?? "de");
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : (langOverride ?? lang) === "en"
            ? "Server unreachable"
            : "Server nicht erreichbar"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    const timer = setInterval(() => void loadAll(), 30_000);
    return () => clearInterval(timer);
  }, []);

  const handleLanguageChange = async (next: AppLanguage) => {
    if (next === lang || switchingLang) return;
    setSwitchingLang(true);
    setLang(next);
    try {
      await api.updateSystemSettings({ language: next });
      await loadAll(next);
      // Allow background re-render on language change to settle cleanly on device hero previews
      setTimeout(() => void loadAll(next), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Language update failed");
    } finally {
      setSwitchingLang(false);
    }
  };

  const activeDevice = selectedDeviceId
    ? devices.find((d) => d.id === selectedDeviceId) ?? null
    : null;

  const isEn = lang === "en";
  const navItems: Array<{
    id: TabId;
    label: string;
    mobileLabel?: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "dashboard", label: isEn ? "Frames" : "Rahmen", icon: LayoutGrid },
    { id: "modules", label: isEn ? "Screens" : "Anzeigen", icon: Layers },
    { id: "schedules", label: isEn ? "Schedules" : "Zeitpläne", icon: CalendarClock },
    {
      id: "settings",
      label: isEn ? "System & Setup" : "System & Einrichtung",
      mobileLabel: "System",
      icon: Settings,
    },
  ];

  return (
    <I18nProvider lang={lang} onChangeLang={(next) => void handleLanguageChange(next)}>
      <div className="min-h-screen bg-[#f4f3ef] text-stone-900 transition-colors dark:bg-[#0a0c10] dark:text-zinc-100">
        {/* Subtle 2px Spectra-6 chromatic accent line */}
        <div
          className="h-[2px] w-full"
          style={{
            background:
              "linear-gradient(90deg, #dc2626 0%, #eab308 33%, #16a34a 66%, #2563eb 100%)",
          }}
        />

        <header className="scrollbar-compensate z-30 border-b border-stone-200/90 bg-white/85 backdrop-blur-xl lg:sticky lg:top-0 dark:border-white/[0.08] dark:bg-[#0d1016]/85">
          <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-2.5 sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-4 lg:py-3">
            <div className="flex items-center justify-between gap-2 lg:contents">
              <button
                type="button"
                onClick={() => {
                  setSelectedDeviceId(null);
                  setTab("dashboard");
                }}
                className="group flex min-w-0 items-center gap-2.5 text-left lg:justify-self-start"
              >
                <BrandEmblem className="h-8 w-8 shrink-0 shadow-sm transition-transform duration-200 group-hover:scale-[1.03]" />
                <span className="truncate text-[17px] leading-none tracking-[-0.02em] sm:text-[18px]">
                  <span className="font-bold text-stone-900 dark:text-white">OpenPaper</span>
                  <span className="ml-1 font-medium text-stone-500 dark:text-zinc-400">Hub</span>
                </span>
              </button>

              {/* Version, Language & Theme controls */}
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 lg:order-3 lg:justify-self-end">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDeviceId(null);
                    setTab("settings");
                  }}
                  title={
                    isEn
                      ? `OpenPaper Hub v${systemInfo?.version ?? APP_VERSION} — Open System & Changelog`
                      : `OpenPaper Hub v${systemInfo?.version ?? APP_VERSION} — System & Changelog öffnen`
                  }
                  aria-label={
                    isEn
                      ? `Version ${systemInfo?.version ?? APP_VERSION} — Open System and Changelog`
                      : `Version ${systemInfo?.version ?? APP_VERSION} — System und Changelog öffnen`
                  }
                  className="hidden h-8 shrink-0 items-center rounded-xl border border-stone-200 bg-white px-2.5 font-mono text-[11px] font-medium text-stone-500 transition hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900 sm:inline-flex sm:h-9 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-400 dark:hover:border-white/[0.16] dark:hover:bg-white/[0.08] dark:hover:text-zinc-100"
                >
                  v{systemInfo?.version ?? APP_VERSION}
                </button>

                <div
                  role="group"
                  aria-label={isEn ? "Dashboard and Screen Language" : "Sprache für Oberfläche und Anzeigen"}
                  className="inline-flex h-8 items-center rounded-xl border border-stone-200 bg-white p-0.5 sm:h-9 dark:border-white/[0.08] dark:bg-white/[0.04]"
                >
                  <Globe className="mx-1 hidden h-3.5 w-3.5 text-stone-400 sm:inline-block dark:text-zinc-500" />
                  {(["de", "en"] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      disabled={switchingLang}
                      onClick={() => void handleLanguageChange(code)}
                      className={`inline-flex h-full items-center rounded-lg px-2 text-[11px] font-bold uppercase transition ${
                        lang === code
                          ? "bg-stone-900 text-white shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                          : "text-stone-500 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-white"
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
                  title={
                    theme === "dark"
                      ? isEn
                        ? "Switch to Light Mode"
                        : "Helles Design aktivieren"
                      : isEn
                        ? "Switch to Dark Mode"
                        : "Dunkles Design aktivieren"
                  }
                  aria-label={isEn ? "Toggle theme" : "Designmodus wechseln"}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700 transition hover:bg-stone-100 sm:h-9 sm:w-9 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]"
                >
                  {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <nav className="grid grid-cols-4 gap-1 rounded-2xl border border-stone-200 bg-stone-100/90 p-1 lg:order-2 lg:flex lg:items-center lg:justify-self-center dark:border-white/[0.08] dark:bg-white/[0.04]">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isCurrent = tab === item.id && !activeDevice;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedDeviceId(null);
                      setTab(item.id);
                    }}
                    className={`inline-flex items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-[11px] font-semibold transition sm:gap-2 sm:px-3.5 sm:text-xs ${
                      isCurrent
                        ? "bg-white text-stone-950 shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-stone-600 hover:text-stone-950 dark:text-zinc-400 dark:hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {item.mobileLabel ? (
                      <>
                        <span className="truncate sm:hidden">{item.mobileLabel}</span>
                        <span className="hidden truncate sm:inline">{item.label}</span>
                      </>
                    ) : (
                      <span className="truncate">{item.label}</span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </header>

        <div className="scrollbar-compensate w-full">
          <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
            {loading ? (
              <div className="flex h-64 items-center justify-center text-sm text-stone-500 dark:text-zinc-400">
                {isEn ? "Loading OpenPaper Hub…" : "Lade OpenPaper Hub…"}
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-red-300 bg-red-50 p-6 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                <strong>{isEn ? "Connection Error:" : "Verbindungsfehler:"}</strong> {error}
              </div>
            ) : activeDevice ? (
              <DeviceDetailPage
                device={activeDevice}
                modules={modules}
                onBack={() => setSelectedDeviceId(null)}
                onUpdated={() => loadAll()}
              />
            ) : tab === "dashboard" ? (
              <DashboardPage
                devices={devices}
                hasModules={modules.some((m) => m.enabled)}
                systemInfo={systemInfo}
                onRefresh={() => loadAll()}
                onOpenDevice={(id) => setSelectedDeviceId(id)}
                onOpenModules={() => setTab("modules")}
                onOpenSchedules={() => setTab("schedules")}
              />
            ) : tab === "modules" ? (
              <ModulesPage
                modules={modules}
                plugins={systemInfo?.plugins ?? []}
                onRefresh={() => loadAll()}
              />
            ) : tab === "schedules" ? (
              <SchedulesPage
                devices={devices}
                modules={modules}
                onRefreshDevices={() => loadAll()}
              />
            ) : (
              <SettingsPage systemInfo={systemInfo} devices={devices} />
            )}
          </main>
        </div>
      </div>
    </I18nProvider>
  );
};
