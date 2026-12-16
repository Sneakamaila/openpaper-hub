import React, { useEffect, useState } from "react";
import { CalendarClock, Layers, LayoutGrid, Settings } from "lucide-react";
import type { DeviceDto, ModuleInstanceDto, SystemInfoDto } from "@openpaper/shared";
import { api } from "./api";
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

  const activeDevice =
    selectedDeviceId ? devices.find((d) => d.id === selectedDeviceId) ?? null : null;

  const navItems: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "dashboard", label: "Geräte", icon: LayoutGrid },
    { id: "modules", label: "Module & Studio", icon: Layers },
    { id: "schedules", label: "Zeitpläne", icon: CalendarClock },
    { id: "settings", label: "System & Setup", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900">
      <header className="sticky top-0 z-30 border-b border-stone-800 bg-stone-950 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => {
              setSelectedDeviceId(null);
              setTab("dashboard");
            }}
            className="flex items-center gap-3 text-left"
          >
            <div className="grid grid-cols-3 gap-0.5 rounded-lg bg-white p-1.5 shadow-sm">
              <span className="h-2 w-2 rounded-xs bg-black" />
              <span className="h-2 w-2 rounded-xs bg-red-600" />
              <span className="h-2 w-2 rounded-xs bg-yellow-400" />
              <span className="h-2 w-2 rounded-xs bg-blue-600" />
              <span className="h-2 w-2 rounded-xs bg-green-600" />
              <span className="h-2 w-2 rounded-xs bg-stone-200" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight">OpenPaper Hub</div>
              <div className="text-[11px] text-stone-400">
                Spectra-6 Zentrale · Batterie-Optimiert
              </div>
            </div>
          </button>

          <nav className="flex flex-wrap gap-1">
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
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    isCurrent
                      ? "bg-white text-stone-950 shadow-sm"
                      : "text-stone-300 hover:bg-stone-800 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {loading ? (
          <div className="flex h-64 items-center justify-center text-sm text-stone-500">
            Lade OpenPaper Hub…
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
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
