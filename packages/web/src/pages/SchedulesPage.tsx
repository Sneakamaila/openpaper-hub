import React, { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type {
  DeviceDto,
  DeviceTimelineDto,
  ModuleInstanceDto,
  ScheduleRuleDto,
} from "@openpaper/shared";
import { api, formatDurationSeconds } from "../api";
import { WakeupTimeline } from "../components/WakeupTimeline";

interface SchedulesPageProps {
  devices: DeviceDto[];
  modules: ModuleInstanceDto[];
  onRefreshDevices: () => Promise<void>;
}

const WEEKDAYS = [
  { id: 1, label: "Mo" },
  { id: 2, label: "Di" },
  { id: 3, label: "Mi" },
  { id: 4, label: "Do" },
  { id: 5, label: "Fr" },
  { id: 6, label: "Sa" },
  { id: 0, label: "So" },
];

const INTERVAL_PRESETS = [
  { sec: 300, label: "5 Min." },
  { sec: 900, label: "15 Min." },
  { sec: 1800, label: "30 Min." },
  { sec: 3600, label: "1 Std." },
  { sec: 10800, label: "3 Std." },
  { sec: 21600, label: "6 Std." },
  { sec: 86400, label: "24 Std." },
];

export const SchedulesPage: React.FC<SchedulesPageProps> = ({
  devices,
  modules,
  onRefreshDevices,
}) => {
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(devices[0]?.id ?? "");
  const [rules, setRules] = useState<ScheduleRuleDto[]>([]);
  const [timeline, setTimeline] = useState<DeviceTimelineDto | null>(null);

  // Create rule state
  const [name, setName] = useState("Neuer Zeitplan");
  const [moduleInstanceId, setModuleInstanceId] = useState(modules[0]?.id ?? "");
  const [priority, setPriority] = useState(20);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 0]);
  const [startTime, setStartTime] = useState("07:00");
  const [endTime, setEndTime] = useState("22:30");
  const [intervalSeconds, setIntervalSeconds] = useState(3600);
  const [creating, setCreating] = useState(false);

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId) ?? devices[0] ?? null;

  const loadScheduleData = async (deviceId: string) => {
    const [r, tl] = await Promise.all([
      api.listSchedules(deviceId),
      api.getDeviceTimeline(deviceId),
    ]);
    setRules(r);
    setTimeline(tl);
  };

  useEffect(() => {
    if (selectedDevice?.id) {
      void loadScheduleData(selectedDevice.id);
    }
  }, [selectedDevice?.id]);

  useEffect(() => {
    if (!moduleInstanceId && modules[0]) {
      setModuleInstanceId(modules[0].id);
    }
  }, [modules]);

  const toggleDay = (d: number) => {
    setDays((prev) =>
      prev.includes(d)
        ? prev.length > 1
          ? prev.filter((x) => x !== d)
          : prev
        : [...prev, d]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDevice || !moduleInstanceId) return;
    setCreating(true);
    try {
      await api.createSchedule({
        deviceId: selectedDevice.id,
        name: name.trim(),
        moduleInstanceId,
        priority,
        enabled: true,
        daysOfWeek: days,
        startTime,
        endTime,
        intervalSeconds,
      });
      await Promise.all([loadScheduleData(selectedDevice.id), onRefreshDevices()]);
    } finally {
      setCreating(false);
    }
  };

  const handleToggleRule = async (rule: ScheduleRuleDto) => {
    if (!selectedDevice) return;
    await api.updateSchedule(rule.id, { enabled: !rule.enabled });
    await Promise.all([loadScheduleData(selectedDevice.id), onRefreshDevices()]);
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (!selectedDevice) return;
    await api.deleteSchedule(ruleId);
    await Promise.all([loadScheduleData(selectedDevice.id), onRefreshDevices()]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            Zeitpläne & Batterie-Budget
          </h1>
          <p className="text-sm text-stone-500">
            Steuere, welches Modul zu welcher Tageszeit läuft. Höhere Prioritäten übersteuern den Standard-Plan.
          </p>
        </div>

        <select
          value={selectedDevice?.id ?? ""}
          onChange={(e) => setSelectedDeviceId(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold"
        >
          {devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} (/{d.slug})
            </option>
          ))}
        </select>
      </div>

      {timeline && <WakeupTimeline timeline={timeline} />}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Existing Rules */}
        <div className="space-y-3 lg:col-span-7">
          <h2 className="text-sm font-bold text-stone-900">
            Aktive Regeln für {selectedDevice?.name ?? "Gerät"} ({rules.length})
          </h2>

          {rules.map((rule) => (
            <div
              key={rule.id}
              className={`rounded-2xl border p-4 shadow-sm transition ${
                rule.enabled
                  ? "border-stone-200 bg-white"
                  : "border-stone-200 bg-stone-50 opacity-65"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-stone-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                      Prio {rule.priority}
                    </span>
                    <h3 className="text-sm font-bold text-stone-900">{rule.name}</h3>
                  </div>
                  <p className="mt-1 text-xs text-stone-600">
                    Modul: <strong>{rule.moduleName ?? rule.moduleInstanceId}</strong> · Fenster:{" "}
                    <strong>
                      {rule.startTime}–{rule.endTime}
                    </strong>{" "}
                    · Intervall: <strong>{formatDurationSeconds(rule.intervalSeconds)}</strong>
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {WEEKDAYS.map((wd) => (
                      <span
                        key={wd.id}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          rule.daysOfWeek.includes(wd.id)
                            ? "bg-stone-900 text-white"
                            : "bg-stone-100 text-stone-400"
                        }`}
                      >
                        {wd.label}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleRule(rule)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                      rule.enabled
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-stone-200 text-stone-700"
                    }`}
                  >
                    {rule.enabled ? "Aktiv" : "Pausiert"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRule(rule.id)}
                    className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    title="Regel löschen"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Create New Rule */}
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm lg:col-span-5"
        >
          <h2 className="text-sm font-bold text-stone-900">Neue Zeitplan-Regel hinzufügen</h2>

          <div>
            <label className="block text-xs font-semibold text-stone-700">Regel-Name</label>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700">Anzuzeigendes Modul</label>
            <select
              required
              value={moduleInstanceId}
              onChange={(e) => setModuleInstanceId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            >
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.pluginId})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700">Wochentage</label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {WEEKDAYS.map((wd) => (
                <button
                  key={wd.id}
                  type="button"
                  onClick={() => toggleDay(wd.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                    days.includes(wd.id)
                      ? "bg-stone-900 text-white"
                      : "bg-stone-100 text-stone-500 hover:bg-stone-200"
                  }`}
                >
                  {wd.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700">Von</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">Bis</label>
              <input
                type="text"
                pattern="^\d{2}:\d{2}$"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                placeholder="22:30 oder 24:00"
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Intervall (Sek.)
              </label>
              <input
                type="number"
                min={60}
                max={86400}
                value={intervalSeconds}
                onChange={(e) => setIntervalSeconds(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Priorität (höher gewinnt)
              </label>
              <input
                type="number"
                min={0}
                max={1000}
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {INTERVAL_PRESETS.map((p) => (
              <button
                key={p.sec}
                type="button"
                onClick={() => setIntervalSeconds(p.sec)}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                  intervalSeconds === p.sec
                    ? "bg-stone-900 text-white"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={creating || !moduleInstanceId}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {creating ? "Speichere…" : "Regel anlegen"}
          </button>
        </form>
      </div>
    </div>
  );
};
