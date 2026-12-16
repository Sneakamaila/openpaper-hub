import React from "react";
import type { TelemetryLogDto } from "@openpaper/shared";

interface BatteryChartProps {
  logs: TelemetryLogDto[];
  ecoVoltageMv: number;
}

export const BatteryChart: React.FC<BatteryChartProps> = ({ logs, ecoVoltageMv }) => {
  const points = logs
    .filter((l) => l.voltageMv !== null && l.voltageMv > 500)
    .slice(0, 60)
    .reverse();

  if (points.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-stone-300 bg-stone-50 text-xs text-stone-500">
        Noch keine echten Spannungsdaten erfasst. Sobald sich dein Rahmen meldet (oder im Simulator), erscheint hier der Verlauf.
      </div>
    );
  }

  const width = 640;
  const height = 180;
  const padX = 44;
  const padY = 18;
  const minV = 3900;
  const maxV = Math.max(5500, ...points.map((p) => p.voltageMv ?? 5500));

  const mapX = (idx: number) =>
    points.length === 1
      ? width / 2
      : padX + (idx / (points.length - 1)) * (width - padX * 2);
  const mapY = (mv: number) =>
    height - padY - ((mv - minV) / (maxV - minV)) * (height - padY * 2);

  const polyline = points
    .map((p, idx) => `${mapX(idx).toFixed(1)},${mapY(p.voltageMv!).toFixed(1)}`)
    .join(" ");

  const cutoffY = mapY(4000);
  const ecoY = mapY(ecoVoltageMv);

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full">
        <line
          x1={padX}
          y1={ecoY}
          x2={width - padX}
          y2={ecoY}
          stroke="#d97706"
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <text x={4} y={ecoY + 4} fontSize="10" fill="#b45309">
          {(ecoVoltageMv / 1000).toFixed(2)}V Eco
        </text>

        <line
          x1={padX}
          y1={cutoffY}
          x2={width - padX}
          y2={cutoffY}
          stroke="#dc2626"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <text x={4} y={cutoffY + 4} fontSize="10" fill="#dc2626">
          4.00V Aus
        </text>

        {points.length > 1 && (
          <polyline
            fill="none"
            stroke="#1c1917"
            strokeWidth="2.5"
            strokeLinejoin="round"
            points={polyline}
          />
        )}

        {points.map((p, idx) => (
          <circle
            key={p.id}
            cx={mapX(idx)}
            cy={mapY(p.voltageMv!)}
            r={3.5}
            fill={p.isSimulated ? "#6366f1" : "#1c1917"}
          >
            <title>{`${new Date(p.timestamp).toLocaleString("de-DE")}: ${(
              p.voltageMv! / 1000
            ).toFixed(2)} V`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
};
