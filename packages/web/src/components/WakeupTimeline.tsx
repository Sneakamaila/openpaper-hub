import React from "react";
import type { DeviceTimelineDto } from "@openpaper/shared";

interface WakeupTimelineProps {
  timeline: DeviceTimelineDto;
}

const RULE_COLORS = [
  "bg-blue-600",
  "bg-emerald-600",
  "bg-amber-500",
  "bg-rose-600",
  "bg-indigo-600",
];

function formatMinute(m: number): string {
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

export const WakeupTimeline: React.FC<WakeupTimelineProps> = ({ timeline }) => {
  const moduleColorMap = new Map<string, string>();
  let colorIdx = 0;

  for (const seg of timeline.segments) {
    if (seg.type === "rule" && seg.moduleInstanceId && !moduleColorMap.has(seg.moduleInstanceId)) {
      moduleColorMap.set(
        seg.moduleInstanceId,
        RULE_COLORS[colorIdx % RULE_COLORS.length]!
      );
      colorIdx++;
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-stone-900">
            24-Stunden-Zeitstrahl & Batterie-Budget ({timeline.date})
          </h3>
          <p className="text-xs text-stone-500">
            Geplante Aufwachvorgänge heute:{" "}
            <strong className="text-stone-900">{timeline.dailyWakeups}×</strong>
            {timeline.ecoActive && (
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                Eco-Modus aktiv (gestreckte Intervalle)
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-stone-800" />
            Nachtruhe (0 Wakeups)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-white ring-2 ring-stone-900" />
            Geplanter Wakeup
          </span>
        </div>
      </div>

      <div className="relative h-10 w-full overflow-hidden rounded-lg bg-stone-100 ring-1 ring-stone-200">
        {timeline.segments.map((seg, i) => {
          const leftPct = (seg.startMinute / 1440) * 100;
          const widthPct = ((seg.endMinute - seg.startMinute) / 1440) * 100;
          const colorClass =
            seg.type === "quiet"
              ? "bg-stone-800 text-stone-200"
              : seg.type === "idle"
                ? "bg-stone-200 text-stone-600"
                : `${moduleColorMap.get(seg.moduleInstanceId ?? "") ?? "bg-blue-600"} text-white`;

          return (
            <div
              key={`${seg.startMinute}-${i}`}
              title={`${formatMinute(seg.startMinute)}–${formatMinute(seg.endMinute)}: ${seg.label}`}
              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
              className={`absolute inset-y-0 flex items-center overflow-hidden px-1.5 text-[10px] font-semibold ${colorClass}`}
            >
              {widthPct > 6 && <span className="truncate">{seg.label}</span>}
            </div>
          );
        })}

        {timeline.wakeups.map((w, idx) => (
          <div
            key={`${w.timestamp}-${idx}`}
            title={`Wakeup ${formatMinute(w.minuteOfDay)} (${w.ruleName})`}
            style={{ left: `${(w.minuteOfDay / 1440) * 100}%` }}
            className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-stone-900 bg-white shadow"
          />
        ))}
      </div>

      <div className="flex justify-between font-mono text-[10px] text-stone-400">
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
