import React, { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ListOrdered,
  Pencil,
  Plus,
  Repeat,
  Save,
  Shuffle,
  SkipForward,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  DeviceDto,
  DeviceTimelineDto,
  ModuleInstanceDto,
  RotationMode,
  ScheduleRuleDto,
} from "@openpaper/shared";
import { api, formatDurationSeconds } from "../api";
import { Time24Input } from "../components/ui";
import { WakeupTimeline } from "../components/WakeupTimeline";
import { useI18n } from "../i18n";

interface SchedulesPageProps {
  devices: DeviceDto[];
  modules: ModuleInstanceDto[];
  onRefreshDevices: () => Promise<void>;
}

export const SchedulesPage: React.FC<SchedulesPageProps> = ({
  devices,
  modules,
  onRefreshDevices,
}) => {
  const { lang, tr } = useI18n();
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(devices[0]?.id ?? "");
  const [rules, setRules] = useState<ScheduleRuleDto[]>([]);
  const [timeline, setTimeline] = useState<DeviceTimelineDto | null>(null);
  const [advancingId, setAdvancingId] = useState<string | null>(null);

  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [name, setName] = useState("Standard");
  const [selectionMode, setSelectionMode] = useState<"single" | "rotation">("single");
  const [moduleInstanceId, setModuleInstanceId] = useState(modules[0]?.id ?? "");
  const [playlistIds, setPlaylistIds] = useState<string[]>([]);
  const [rotationMode, setRotationMode] = useState<RotationMode>("sequential");
  const [priority, setPriority] = useState(20);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 0]);
  const [startTime, setStartTime] = useState("07:00");
  const [endTime, setEndTime] = useState("22:30");
  const [intervalSeconds, setIntervalSeconds] = useState(3600);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const weekdays =
    lang === "en"
      ? [
          { id: 1, label: "Mon" },
          { id: 2, label: "Tue" },
          { id: 3, label: "Wed" },
          { id: 4, label: "Thu" },
          { id: 5, label: "Fri" },
          { id: 6, label: "Sat" },
          { id: 0, label: "Sun" },
        ]
      : [
          { id: 1, label: "Mo" },
          { id: 2, label: "Di" },
          { id: 3, label: "Mi" },
          { id: 4, label: "Do" },
          { id: 5, label: "Fr" },
          { id: 6, label: "Sa" },
          { id: 0, label: "So" },
        ];

  const intervalPresets =
    lang === "en"
      ? [
          { sec: 300, label: "5m" },
          { sec: 900, label: "15m" },
          { sec: 1800, label: "30m" },
          { sec: 3600, label: "1h" },
          { sec: 7200, label: "2h" },
          { sec: 10800, label: "3h" },
          { sec: 21600, label: "6h" },
          { sec: 86400, label: "24h" },
        ]
      : [
          { sec: 300, label: "5 Min." },
          { sec: 900, label: "15 Min." },
          { sec: 1800, label: "30 Min." },
          { sec: 3600, label: "1 Std." },
          { sec: 7200, label: "2 Std." },
          { sec: 10800, label: "3 Std." },
          { sec: 21600, label: "6 Std." },
          { sec: 86400, label: "24 Std." },
        ];

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId) ?? devices[0] ?? null;
  const enabledModules = modules.filter((m) => m.enabled);
  const moduleById = new Map(modules.map((m) => [m.id, m]));

  const loadScheduleData = async (deviceId: string) => {
    const [r, tl] = await Promise.all([
      api.listSchedules(deviceId),
      api.getDeviceTimeline(deviceId),
    ]);
    setRules(r);
    setTimeline(tl);
  };

  const resetForm = () => {
    setEditingRuleId(null);
    setName("Standard");
    setSelectionMode("single");
    setModuleInstanceId(modules[0]?.id ?? "");
    setPlaylistIds([]);
    setRotationMode("sequential");
    setPriority(20);
    setDays([1, 2, 3, 4, 5, 6, 0]);
    setStartTime("07:00");
    setEndTime("22:30");
    setIntervalSeconds(3600);
    setFormError(null);
  };

  useEffect(() => {
    resetForm();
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

  const handleModeSwitch = (mode: "single" | "rotation") => {
    setSelectionMode(mode);
    if (mode === "rotation" && playlistIds.length === 0) {
      if (enabledModules.length >= 2) {
        setPlaylistIds(enabledModules.map((m) => m.id));
      } else if (moduleInstanceId) {
        setPlaylistIds([moduleInstanceId]);
      }
    } else if (mode === "single" && !moduleInstanceId && playlistIds[0]) {
      setModuleInstanceId(playlistIds[0]);
    }
  };

  const handlePrepareQuickRotation = () => {
    const ids = enabledModules.map((m) => m.id);
    setEditingRuleId(null);
    setName(tr("Stündliche Rotation", "Hourly Rotation"));
    setSelectionMode("rotation");
    setPlaylistIds(ids);
    setRotationMode("sequential");
    setPriority(Math.max(20, ...rules.map((r) => r.priority + 10)));
    setDays([1, 2, 3, 4, 5, 6, 0]);
    setStartTime("00:00");
    setEndTime("24:00");
    setIntervalSeconds(3600);
    setFormError(null);
  };

  const handleEditRule = (rule: ScheduleRuleDto) => {
    const ids =
      rule.moduleInstanceIds.length > 0 ? rule.moduleInstanceIds : [rule.moduleInstanceId];
    setEditingRuleId(rule.id);
    setName(rule.name);
    setSelectionMode(ids.length > 1 ? "rotation" : "single");
    setModuleInstanceId(ids[0] ?? modules[0]?.id ?? "");
    setPlaylistIds(ids);
    setRotationMode(rule.rotationMode ?? "sequential");
    setPriority(rule.priority);
    setDays(rule.daysOfWeek);
    setStartTime(rule.startTime);
    setEndTime(rule.endTime);
    setIntervalSeconds(rule.intervalSeconds);
    setFormError(null);
  };

  const movePlaylistItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= playlistIds.length) return;
    setPlaylistIds((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved!);
      return next;
    });
  };

  const removePlaylistItem = (index: number) => {
    setPlaylistIds((prev) => prev.filter((_, idx) => idx !== index));
  };

  const addPlaylistItem = (id: string) => {
    setPlaylistIds((prev) => (prev.length >= 32 ? prev : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDevice) return;
    const targetIds =
      selectionMode === "rotation" ? playlistIds : moduleInstanceId ? [moduleInstanceId] : [];
    if (targetIds.length === 0) {
      setFormError(
        tr("Bitte mindestens eine Anzeige auswählen.", "Please select at least one screen.")
      );
      return;
    }

    setCreating(true);
    setFormError(null);
    try {
      const payload = {
        name: name.trim(),
        moduleInstanceId: targetIds[0]!,
        moduleInstanceIds: targetIds,
        rotationMode: selectionMode === "rotation" ? rotationMode : "sequential",
        priority,
        daysOfWeek: days,
        startTime,
        endTime,
        intervalSeconds,
      };
      if (editingRuleId) {
        await api.updateSchedule(editingRuleId, payload);
      } else {
        await api.createSchedule({
          deviceId: selectedDevice.id,
          enabled: true,
          ...payload,
        });
      }
      resetForm();
      await Promise.all([loadScheduleData(selectedDevice.id), onRefreshDevices()]);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : tr("Speichern fehlgeschlagen", "Failed to save")
      );
    } finally {
      setCreating(false);
    }
  };

  const handleToggleRule = async (rule: ScheduleRuleDto) => {
    if (!selectedDevice) return;
    await api.updateSchedule(rule.id, { enabled: !rule.enabled });
    await Promise.all([loadScheduleData(selectedDevice.id), onRefreshDevices()]);
  };

  const handleAdvanceRule = async (rule: ScheduleRuleDto) => {
    if (!selectedDevice) return;
    setAdvancingId(rule.id);
    try {
      await api.advanceSchedule(rule.id);
      await Promise.all([loadScheduleData(selectedDevice.id), onRefreshDevices()]);
    } finally {
      setAdvancingId(null);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (!selectedDevice) return;
    if (editingRuleId === ruleId) resetForm();
    await api.deleteSchedule(ruleId);
    await Promise.all([loadScheduleData(selectedDevice.id), onRefreshDevices()]);
  };

  const showQuickRotationBanner =
    !editingRuleId &&
    !rules.some((r) => r.moduleInstanceIds.length > 1) &&
    enabledModules.length >= 2;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-white">
            {tr("Zeitpläne & Rotation", "Schedules & Rotation")}
          </h1>
          <p className="text-sm text-stone-500 dark:text-zinc-400">
            {tr(
              "Steuere Zeitfenster, automatische Wechsel-Playlists und das tägliche Batterie-Budget für jeden Rahmen.",
              "Manage time windows, rotating screen playlists, and the daily battery wakeup budget for each frame."
            )}
          </p>
        </div>

        <select
          value={selectedDevice?.id ?? ""}
          onChange={(e) => setSelectedDeviceId(e.target.value)}
          aria-label={tr("Rahmen wählen", "Select frame")}
          className="studio-input w-full font-semibold sm:w-auto sm:min-w-[260px] sm:max-w-[380px]"
        >
          {devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} (/{d.slug})
            </option>
          ))}
        </select>
      </div>

      {showQuickRotationBanner && (
        <div className="studio-card flex flex-wrap items-center justify-between gap-4 border-blue-500/25 bg-blue-500/[0.06] p-4 sm:p-5 dark:border-blue-400/25 dark:bg-blue-500/[0.08]">
          <div className="flex min-w-0 items-start gap-3">
            <div className="mt-0.5 shrink-0 rounded-xl bg-blue-500/15 p-2 text-blue-600 dark:text-blue-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-stone-900 dark:text-white">
                {tr(
                  "Mehrere Anzeigen automatisch stündlich abwechseln?",
                  "Want multiple screens to alternate automatically every hour?"
                )}
              </h2>
              <p className="mt-0.5 text-xs text-stone-600 dark:text-zinc-400">
                {tr(
                  `Du hast ${enabledModules.length} aktive Anzeigen. Übernimm alle per Klick in eine stündliche Rotations-Playlist und speichere.`,
                  `You have ${enabledModules.length} active screens. Load all of them into an hourly rotation playlist in one click.`
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handlePrepareQuickRotation}
            className="studio-btn-primary shrink-0"
          >
            <Repeat className="h-3.5 w-3.5" />
            {tr("Stündliche Rotation vorbereiten", "Prepare Hourly Rotation")}
          </button>
        </div>
      )}

      {timeline && <WakeupTimeline timeline={timeline} />}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-3 lg:col-span-7">
          <h2 className="text-sm font-bold text-stone-900 dark:text-white">
            {tr("Aktive Regeln für", "Active Rules for")}{" "}
            {selectedDevice?.name ?? tr("Rahmen", "Frame")} ({rules.length})
          </h2>

          {rules.map((rule) => {
            const ids =
              rule.moduleInstanceIds.length > 0 ? rule.moduleInstanceIds : [rule.moduleInstanceId];
            const isRotation = ids.length > 1;
            const resolvedMods = ids.map((id, idx) => {
              const ref = rule.modules?.[idx] ?? moduleById.get(id);
              return {
                id,
                name: ref?.name ?? rule.moduleName ?? id,
                pluginId: ref?.pluginId ?? rule.pluginId ?? "",
              };
            });
            const activeSeqIdx = isRotation ? rule.rotationStep % ids.length : 0;
            const activeShuffleModId =
              selectedDevice?.activeRotation?.ruleId === rule.id
                ? selectedDevice.activeModuleInstanceId
                : null;
            const isBeingEdited = editingRuleId === rule.id;

            return (
              <div
                key={rule.id}
                className={`studio-card min-w-0 p-4 sm:p-5 transition ${!rule.enabled ? "opacity-60" : ""} ${
                  isBeingEdited ? "ring-2 ring-blue-500/60" : ""
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-blue-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-700 dark:text-blue-300">
                        {tr("Priorität", "Priority")} {rule.priority}
                      </span>
                      <h3 className="text-sm font-bold text-stone-900 dark:text-white">
                        {rule.name}
                      </h3>
                      {isRotation && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                          {rule.rotationMode === "shuffle" ? (
                            <Shuffle className="h-3 w-3" />
                          ) : (
                            <Repeat className="h-3 w-3" />
                          )}
                          Rotation · {ids.length} {tr("Anzeigen", "Screens")} ·{" "}
                          {rule.rotationMode === "shuffle"
                            ? tr("Zufällig", "Shuffle")
                            : tr("Reihenfolge", "Sequence")}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-stone-600 dark:text-zinc-400">
                      {!isRotation && (
                        <>
                          {tr("Anzeige:", "Screen:")}{" "}
                          <strong className="text-stone-900 dark:text-zinc-100">
                            {resolvedMods[0]?.name ?? rule.moduleInstanceId}
                          </strong>{" "}
                          ·{" "}
                        </>
                      )}
                      {tr("Zeitfenster:", "Window:")}{" "}
                      <strong className="font-mono tabular-nums text-stone-900 dark:text-zinc-100">
                        {rule.startTime}–{rule.endTime}
                      </strong>{" "}
                      · {tr("Intervall:", "Interval:")}{" "}
                      <strong className="text-stone-900 dark:text-zinc-100">
                        {formatDurationSeconds(rule.intervalSeconds, lang)}
                      </strong>
                    </p>

                    {isRotation && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {resolvedMods.map((mod, idx) => {
                          const isCurrent =
                            rule.rotationMode === "sequential"
                              ? idx === activeSeqIdx
                              : activeShuffleModId === mod.id &&
                                idx === resolvedMods.findIndex((x) => x.id === activeShuffleModId);
                          return (
                            <span
                              key={`${rule.id}-${mod.id}-${idx}`}
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                                isCurrent
                                  ? "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/35 dark:text-emerald-300"
                                  : "bg-stone-100 text-stone-600 dark:bg-white/[0.06] dark:text-zinc-300"
                              }`}
                            >
                              <span className="font-mono text-[10px] opacity-70">{idx + 1}.</span>
                              {mod.name}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5">
                      {weekdays.map((wd) => (
                        <span
                          key={wd.id}
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            rule.daysOfWeek.includes(wd.id)
                              ? "bg-stone-900 text-white dark:bg-zinc-200 dark:text-zinc-950"
                              : "bg-stone-100 text-stone-400 dark:bg-white/[0.05] dark:text-zinc-600"
                          }`}
                        >
                          {wd.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-stone-200/70 pt-2.5 sm:shrink-0 sm:border-t-0 sm:pt-0 dark:border-white/[0.06]">
                    {isRotation && (
                      <button
                        type="button"
                        disabled={advancingId === rule.id}
                        onClick={() => void handleAdvanceRule(rule)}
                        title={tr("Sofort zur nächsten Anzeige wechseln", "Advance to next screen")}
                        className="inline-flex items-center gap-1 rounded-lg bg-stone-100 px-2.5 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-200 dark:bg-white/[0.08] dark:text-zinc-200 dark:hover:bg-white/[0.14]"
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                        {advancingId === rule.id ? "…" : tr("Nächstes", "Next")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleEditRule(rule)}
                      className="rounded-lg p-1.5 text-stone-500 transition hover:bg-stone-100 hover:text-stone-900 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
                      title={tr("Regel bearbeiten", "Edit rule")}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleRule(rule)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        rule.enabled
                          ? "bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300"
                          : "bg-stone-200 text-stone-700 dark:bg-white/10 dark:text-zinc-300"
                      }`}
                    >
                      {rule.enabled ? tr("Aktiv", "Active") : tr("Pausiert", "Paused")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteRule(rule.id)}
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-red-500/15 hover:text-red-500"
                      title={tr("Regel löschen", "Delete rule")}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="studio-card min-w-0 space-y-4 p-5 sm:p-6 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-stone-900 dark:text-white">
              {editingRuleId
                ? tr("Zeitplan-Regel bearbeiten", "Edit Schedule Rule")
                : tr("Neue Zeitplan-Regel hinzufügen", "Add New Schedule Rule")}
            </h2>
            {editingRuleId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-stone-500 hover:bg-stone-100 dark:text-zinc-400 dark:hover:bg-white/[0.08]"
              >
                <X className="h-3.5 w-3.5" />
                {tr("Abbrechen", "Cancel")}
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
              {tr("Name der Regel", "Rule Name")}
            </label>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="studio-input mt-1"
            />
          </div>

          {/* Mode Toggle: Single Screen vs Playlist Rotation */}
          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
              {tr("Modus", "Mode")}
            </label>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-xl border border-stone-200 bg-stone-100 p-1 dark:border-white/[0.08] dark:bg-white/[0.04]">
              <button
                type="button"
                onClick={() => handleModeSwitch("single")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  selectionMode === "single"
                    ? "bg-white text-stone-950 shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                    : "text-stone-600 dark:text-zinc-400"
                }`}
              >
                {tr("Einzelne Anzeige", "Single Screen")}
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch("rotation")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  selectionMode === "rotation"
                    ? "bg-white text-stone-950 shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                    : "text-stone-600 dark:text-zinc-400"
                }`}
              >
                <Repeat className="h-3.5 w-3.5" />
                {tr("Rotation (Playlist)", "Rotation (Playlist)")}
              </button>
            </div>
          </div>

          {selectionMode === "single" ? (
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Gewünschte Anzeige", "Screen to Display")}
              </label>
              <select
                required
                value={moduleInstanceId}
                onChange={(e) => setModuleInstanceId(e.target.value)}
                className="studio-input mt-1"
              >
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="studio-subcard space-y-3 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-800 dark:text-zinc-200">
                  {tr("Rotations-Reihenfolge", "Playlist Order")} ({playlistIds.length}/32)
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setPlaylistIds(enabledModules.map((m) => m.id))}
                    className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    {tr("Alle aktivierten Anzeigen", "All enabled screens")}
                  </button>
                  {playlistIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPlaylistIds([])}
                      className="font-semibold text-stone-500 hover:underline dark:text-zinc-400"
                    >
                      {tr("Leeren", "Clear")}
                    </button>
                  )}
                </div>
              </div>

              {playlistIds.length === 0 ? (
                <p className="rounded-lg border border-dashed border-stone-300 px-3 py-2 text-xs text-stone-500 dark:border-white/10 dark:text-zinc-400">
                  {tr(
                    "Noch keine Anzeigen gewählt — klicke unten auf die Anzeigen, um sie hinzuzufügen.",
                    "No screens selected yet — click screens below to add them to the playlist."
                  )}
                </p>
              ) : (
                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                  {playlistIds.map((pid, idx) => {
                    const mod = moduleById.get(pid);
                    return (
                      <div
                        key={`${pid}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-stone-200/90 bg-white px-2.5 py-1.5 text-xs dark:border-white/[0.08] dark:bg-[#0b0e14]"
                      >
                        <div className="min-w-0 flex-1 truncate">
                          <span className="mr-1.5 inline-block w-4 font-mono text-[11px] font-bold text-stone-400 dark:text-zinc-500">
                            {idx + 1}.
                          </span>
                          <span className="font-semibold text-stone-900 dark:text-zinc-100">
                            {mod?.name ?? pid}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => movePlaylistItem(idx, -1)}
                            className="rounded p-1 text-stone-500 hover:bg-stone-100 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-white/10"
                            title={tr("Nach oben", "Move up")}
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === playlistIds.length - 1}
                            onClick={() => movePlaylistItem(idx, 1)}
                            className="rounded p-1 text-stone-500 hover:bg-stone-100 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-white/10"
                            title={tr("Nach unten", "Move down")}
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removePlaylistItem(idx)}
                            className="rounded p-1 text-stone-400 hover:bg-red-500/15 hover:text-red-500"
                            title={tr("Entfernen", "Remove")}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
                  {tr("Anzeige hinzufügen:", "Add screen:")}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {modules.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={playlistIds.length >= 32}
                      onClick={() => addPlaylistItem(m.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-semibold text-stone-700 transition hover:border-stone-400 hover:bg-stone-50 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.1]"
                    >
                      <Plus className="h-3 w-3" />
                      {m.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
                  {tr("Wechsel-Art", "Rotation Order")}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRotationMode("sequential")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      rotationMode === "sequential"
                        ? "bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                        : "bg-white text-stone-600 ring-1 ring-stone-200 dark:bg-white/[0.04] dark:text-zinc-300 dark:ring-white/[0.08]"
                    }`}
                  >
                    <ListOrdered className="h-3.5 w-3.5" />
                    {tr("Der Reihe nach", "Sequential")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotationMode("shuffle")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      rotationMode === "shuffle"
                        ? "bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                        : "bg-white text-stone-600 ring-1 ring-stone-200 dark:bg-white/[0.04] dark:text-zinc-300 dark:ring-white/[0.08]"
                    }`}
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    {tr("Zufällig (ohne Wiederholung)", "Shuffle (no repeat)")}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
              {tr("Wochentage", "Days of Week")}
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {weekdays.map((wd) => (
                <button
                  key={wd.id}
                  type="button"
                  onClick={() => toggleDay(wd.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                    days.includes(wd.id)
                      ? "bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "bg-stone-100 text-stone-500 hover:bg-stone-200 dark:bg-white/[0.05] dark:text-zinc-400 dark:hover:bg-white/10"
                  }`}
                >
                  {wd.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Von (24h)", "From (24h)")}
              </label>
              <Time24Input
                value={startTime}
                onChange={setStartTime}
                ariaLabel={tr("Startzeit", "Start time")}
                placeholder="07:00"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Bis (24h)", "To (24h)")}
              </label>
              <Time24Input
                value={endTime}
                onChange={setEndTime}
                allow24
                ariaLabel={tr("Endzeit", "End time")}
                placeholder="22:30"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 items-end gap-3">
            <div>
              <label className="flex items-center justify-between text-xs font-semibold text-stone-700 dark:text-zinc-300">
                <span>{tr("Wechsel-Intervall (Sek.)", "Interval (sec)")}</span>
                <span className="font-mono text-[11px] font-medium text-stone-500 dark:text-zinc-400">
                  = {formatDurationSeconds(intervalSeconds, lang)}
                </span>
              </label>
              <input
                type="number"
                min={60}
                max={86400}
                value={intervalSeconds}
                onChange={(e) => setIntervalSeconds(Number(e.target.value))}
                className="studio-input mt-1 font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Priorität (höher gewinnt)", "Priority (higher wins)")}
              </label>
              <input
                type="number"
                min={0}
                max={1000}
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
                className="studio-input mt-1 font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {intervalPresets.map((p) => (
              <button
                key={p.sec}
                type="button"
                onClick={() => setIntervalSeconds(p.sec)}
                className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                  intervalSeconds === p.sec
                    ? "bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200 dark:bg-white/[0.05] dark:text-zinc-300 dark:hover:bg-white/10"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {formError && (
            <div className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={
              creating ||
              (selectionMode === "rotation" ? playlistIds.length === 0 : !moduleInstanceId)
            }
            className="studio-btn-primary w-full py-2.5"
          >
            {editingRuleId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {creating
              ? tr("Speichere…", "Saving…")
              : editingRuleId
                ? tr("Änderungen speichern", "Save Changes")
                : tr("Regel anlegen", "Create Rule")}
          </button>
        </form>
      </div>
    </div>
  );
};
