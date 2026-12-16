import React, { useEffect, useState } from "react";
import { CalendarClock, Layers, LayoutGrid, Moon, Settings, Sun } from "lucide-react";
import type { DeviceDto, ModuleInstanceDto, SystemInfoDto } from "@openpaper/shared";
import { api } from "./api";
import { BrandEmblem } from "./components/ui";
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

  const loadAll = async () => {
    try {
      const [devs, mods, sys] = await Promise.all([
        api.listDevices(),
        api.listModules(),
        api.getSystemInfo(),
      ]);
      setDevices(devs);
      setModules(mods);
      setSystemInfo(sys);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Server nicht erreichbar");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    const timer = setInterval(() => void loadAll(), 30_000);
    return () => clearInterval(timer);
  }, []);

  const activeDevice = selectedDeviceId
    ? devices.find((d) => d.id === selectedDeviceId) ?? null
    : null;

  const navItems: Array<{
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "dashboard", label: "Geräte", icon: LayoutGrid },
    { id: "modules", label: "Module & Studio", icon: Layers },
    { id: "schedules", label: "Zeitpläne", icon: CalendarClock },
    { id: "settings", label: "System & Setup", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#f4f3ef] text-stone-900 transition-colors dark:bg-[#0a0c10] dark:text-zinc-100">
      {/* Subtle 2px Spectra-6 chromatic accent line */}
      <div
        className="h-[2px] w-full"
        style={{
          background:
            "linear-gradient(90deg, #dc2626 0%, #eab308 33%, #16a34a 66%, #2563eb 100%)",
        }}
      />

      <header className="sticky top-0 z-30 border-b border-stone-200/90 bg-white/80 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#0d1016]/85">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => {
              setSelectedDeviceId(null);
              setTab("dashboard");
            }}
            className="flex items-center gap-3 text-left"
          >
            <BrandEmblem className="h-9 w-9 shrink-0 shadow-sm" />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-stone-900 dark:text-white">
                  OpenPaper Hub
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-500/20 dark:text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  v{systemInfo?.version ?? "0.1.0"}
                </span>
              </div>
              <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                Spectra-6 E-Paper Studio · Batterie-First
              </div>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <nav className="flex flex-wrap items-center gap-1 rounded-2xl border border-stone-200 bg-stone-100/90 p-1 dark:border-white/[0.08] dark:bg-white/[0.04]">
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
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                      isCurrent
                        ? "bg-white text-stone-950 shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-stone-600 hover:text-stone-950 dark:text-zinc-400 dark:hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              title={theme === "dark" ? "Helles Studio aktivieren" : "Dunkles Studio aktivieren"}
              aria-label="Designmodus wechseln"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700 transition hover:bg-stone-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {loading ? (
          <div className="flex h-64 items-center justify-center text-sm text-stone-500 dark:text-zinc-400">
            Lade OpenPaper Hub…
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-300 bg-red-50 p-6 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            <strong>Verbindungsfehler:</strong> {error}
          </div>
        ) : activeDevice ? (
          <DeviceDetailPage
            device={activeDevice}
            modules={modules}
            onBack={() => setSelectedDeviceId(null)}
            onUpdated={loadAll}
          />
        ) : tab === "dashboard" ? (
          <DashboardPage
            devices={devices}
            systemInfo={systemInfo}
            onRefresh={loadAll}
            onOpenDevice={(id) => setSelectedDeviceId(id)}
          />
        ) : tab === "modules" ? (
          <ModulesPage
            modules={modules}
            plugins={systemInfo?.plugins ?? []}
            onRefresh={loadAll}
          />
        ) : tab === "schedules" ? (
          <SchedulesPage
            devices={devices}
            modules={modules}
            onRefreshDevices={loadAll}
          />
        ) : (
          <SettingsPage systemInfo={systemInfo} devices={devices} />
        )}
      </main>
    </div>
  );
};
