import React from "react";
import type { DeviceTimelineDto } from "@openpaper/shared";
import { useI18n } from "../i18n";

interface WakeupTimelineProps {
  timeline: DeviceTimelineDto;
  compact?: boolean;
}

const RULE_PALETTE = [
  { bg: "bg-blue-600/85 dark:bg-blue-500/80", dot: "bg-blue-500" },
  { bg: "bg-emerald-600/85 dark:bg-emerald-500/80", dot: "bg-emerald-500" },
  { bg: "bg-amber-500/90 dark:bg-amber-400/85", dot: "bg-amber-400" },
  { bg: "bg-rose-600/85 dark:bg-rose-500/80", dot: "bg-rose-500" },
  { bg: "bg-indigo-600/85 dark:bg-indigo-500/80", dot: "bg-indigo-500" },
  { bg: "bg-cyan-600/85 dark:bg-cyan-500/80", dot: "bg-cyan-500" },
  { bg: "bg-violet-600/85 dark:bg-violet-500/80", dot: "bg-violet-500" },
  { bg: "bg-orange-600/85 dark:bg-orange-500/80", dot: "bg-orange-500" },
];

function formatMinute(m: number): string {
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function getCurrentMinuteInTimezone(timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  let hour = 0;
  let minute = 0;
  for (const p of parts) {
    if (p.type === "hour") {
      const h = Number(p.value);
      hour = h === 24 ? 0 : h;
    } else if (p.type === "minute") {
      minute = Number(p.value);
    }
  }
  return hour * 60 + minute;
}

export const WakeupTimeline: React.FC<WakeupTimelineProps> = ({
  timeline,
  compact = false,
}) => {
  const { tr } = useI18n();
  const moduleColorMap = new Map<string, { bg: string; dot: string; label: string }>();
  let colorIdx = 0;

  for (const seg of timeline.segments) {
    if (seg.type === "rule") {
      const key = seg.moduleInstanceId ?? seg.label;
      if (!moduleColorMap.has(key)) {
        const palette = RULE_PALETTE[colorIdx % RULE_PALETTE.length]!;
        moduleColorMap.set(key, {
          ...palette,
          label: seg.moduleName ?? seg.label,
        });
        colorIdx++;
      }
    }
  }

  const nowMinute = getCurrentMinuteInTimezone(timeline.timezone);
  const nowPct = Math.min(99.5, Math.max(0.5, (nowMinute / 1440) * 100));

  return (
    <div
      className={
        compact
          ? "studio-subcard p-4 space-y-3"
          : "studio-card p-5 sm:p-6 space-y-4"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-zinc-300">
            {tr("24-Stunden-Zeitstrahl", "24-Hour Timeline")} {!compact && `(${timeline.date})`}
          </h3>
          <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-400">
            {tr("Geplante Abrufe heute:", "Scheduled refreshes today:")}{" "}
            <strong className="font-mono tabular-nums text-stone-900 dark:text-white">
              {timeline.dailyWakeups}×
            </strong>
            {timeline.ecoActive && (
              <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                {tr("Sparmodus aktiv", "Eco mode active")}
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-600 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-stone-800 dark:bg-zinc-700" />
            {tr("Nachtruhe", "Quiet hours")}
          </span>
          {Array.from(moduleColorMap.entries()).map(([key, entry]) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-sm ${entry.dot}`} />
              {entry.label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-cyan-400 ring-2 ring-cyan-400/30" />
            {tr("Abruf", "Refresh")}
          </span>
        </div>
      </div>

      {/* Multi-Track Timeline (Zero overlap between segment text and wakeup dots) */}
      <div className="relative pt-4">
        {/* Current time pill */}
        <div
          style={{ left: `${nowPct}%` }}
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded bg-rose-600 px-1.5 py-[1px] font-mono text-[9px] font-bold tracking-wide text-white shadow"
        >
          {formatMinute(nowMinute)}
        </div>

        {/* Track 1: Active Schedule & Quiet Hours Blocks */}
        <div className="relative h-7 w-full overflow-hidden rounded-lg bg-stone-200 ring-1 ring-stone-300/70 dark:bg-[#0b0e14] dark:ring-white/[0.08]">
          {timeline.segments.map((seg, i) => {
            const leftPct = (seg.startMinute / 1440) * 100;
            const widthPct = ((seg.endMinute - seg.startMinute) / 1440) * 100;

            if (seg.type === "quiet") {
              return (
                <div
                  key={`${seg.startMinute}-${i}`}
                  title={`${formatMinute(seg.startMinute)}–${formatMinute(seg.endMinute)}: ${tr(
                    "Nachtruhe (0 Abrufe)",
                    "Quiet hours (0 refreshes)"
                  )}`}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  className="quiet-hatch absolute inset-y-0 flex items-center overflow-hidden bg-stone-800/90 px-2 text-[10px] font-semibold text-stone-300 dark:bg-zinc-800/90 dark:text-zinc-400"
                >
                  {widthPct >= 14 && <span className="truncate">{tr("Nachtruhe", "Quiet hours")}</span>}
                </div>
              );
            }

            if (seg.type === "idle") {
              return (
                <div
                  key={`${seg.startMinute}-${i}`}
                  title={`${formatMinute(seg.startMinute)}–${formatMinute(seg.endMinute)}: ${tr(
                    "Leerlauf",
                    "Idle"
                  )}`}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  className="absolute inset-y-0 bg-stone-200 dark:bg-zinc-900"
                />
              );
            }

            const style = moduleColorMap.get(seg.moduleInstanceId ?? seg.label);
            const segTooltip =
              seg.ruleName && seg.moduleName && seg.ruleName !== seg.moduleName
                ? `${seg.ruleName} → ${seg.moduleName}`
                : seg.label;
            return (
              <div
                key={`${seg.startMinute}-${i}`}
                title={`${formatMinute(seg.startMinute)}–${formatMinute(seg.endMinute)}: ${segTooltip}`}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                className={`absolute inset-y-0 flex items-center overflow-hidden border-r border-black/15 px-2 text-[11px] font-semibold text-white ${
                  style?.bg ?? "bg-blue-600/85"
                }`}
              >
                {widthPct >= 14 && <span className="truncate">{seg.label}</span>}
              </div>
            );
          })}

          {/* Now hairline inside Track 1 */}
          <div
            style={{ left: `${nowPct}%` }}
            className="pointer-events-none absolute inset-y-0 w-[2px] -translate-x-1/2 bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]"
          />
        </div>

        {/* Track 2: Dedicated Wakeup Precision Rail */}
        <div className="relative mt-2 h-4 w-full">
          <div className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-stone-300 dark:bg-white/[0.1]" />
          <div
            style={{ left: `${nowPct}%` }}
            className="pointer-events-none absolute inset-y-0 w-[2px] -translate-x-1/2 bg-rose-500/70"
          />
          {timeline.wakeups.map((w, idx) => (
            <div
              key={`${w.timestamp}-${idx}`}
              title={`${tr("Abruf", "Refresh")} ${formatMinute(w.minuteOfDay)} · ${
                w.moduleName && w.moduleName !== w.ruleName
                  ? `${w.ruleName} → ${w.moduleName}`
                  : w.ruleName
              }`}
              style={{ left: `${(w.minuteOfDay / 1440) * 100}%` }}
              className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-cyan-500 shadow-[0_0_8px_rgba(6,182,212,0.75)] transition-transform hover:scale-125 dark:border-[#0a0c10] dark:bg-cyan-400"
            />
          ))}
        </div>
      </div>

      <div className="flex justify-between font-mono text-[10px] tabular-nums text-stone-400 dark:text-zinc-500">
        <span>00:00</span>
        <span>04:00</span>
        <span>08:00</span>
        <span>12:00</span>
        <span>16:00</span>
        <span>20:00</span>
        <span>24:00</span>
      </div>
    </div>
  );
};
