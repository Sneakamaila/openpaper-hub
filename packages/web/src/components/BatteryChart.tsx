import React from "react";
import type { TelemetryLogDto } from "@openpaper/shared";
import { useI18n } from "../i18n";

interface BatteryChartProps {
  logs: TelemetryLogDto[];
  ecoVoltageMv: number;
}

export const BatteryChart: React.FC<BatteryChartProps> = ({ logs, ecoVoltageMv }) => {
  const { lang, tr } = useI18n();
  const points = logs
    .filter((l) => l.voltageMv !== null && l.voltageMv > 500)
    .slice(0, 60)
    .reverse();

  if (points.length === 0) {
    return (
      <div className="studio-subcard flex h-44 items-center justify-center border-dashed p-6 text-center text-xs text-stone-500 dark:text-zinc-400">
        {tr(
          "Noch keine Spannungsdaten erfasst. Sobald sich dein paperlesspaper Rahmen zum ersten Mal meldet, erscheint hier der Batterieverlauf.",
          "No voltage readings recorded yet. Once your paperlesspaper frame checks in, the battery discharge curve appears here."
        )}
      </div>
    );
  }

  const width = 640;
  const height = 190;
  const padX = 72;
  const padY = 20;
  const minV = 3900;
  const maxV = Math.max(5500, ...points.map((p) => p.voltageMv ?? 5500)) + 150;

  const mapX = (idx: number) =>
    points.length === 1
      ? width / 2
      : padX + (idx / (points.length - 1)) * (width - padX - 18);
  const mapY = (mv: number) =>
    height - padY - ((mv - minV) / (maxV - minV)) * (height - padY * 2);

  const polyline = points
    .map((p, idx) => `${mapX(idx).toFixed(1)},${mapY(p.voltageMv!).toFixed(1)}`)
    .join(" ");

  const cutoffY = mapY(4000);
  const ecoY = mapY(ecoVoltageMv);

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-48 w-full">
        <defs>
          <linearGradient id="voltGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        <line
          x1={padX}
          y1={ecoY}
          x2={width - 18}
          y2={ecoY}
          stroke="#f59e0b"
          strokeOpacity="0.65"
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <text x={4} y={ecoY + 3} fontSize="10" fill="#f59e0b" fontFamily="monospace">
          {lang === "en"
            ? `${(ecoVoltageMv / 1000).toFixed(2)}V Eco`
            : `${(ecoVoltageMv / 1000).toFixed(2).replace(".", ",")}V Spar`}
        </text>

        <line
          x1={padX}
          y1={cutoffY}
          x2={width - 18}
          y2={cutoffY}
          stroke="#ef4444"
          strokeOpacity="0.7"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <text x={4} y={cutoffY + 3} fontSize="10" fill="#ef4444" fontFamily="monospace">
          {lang === "en" ? "4.00V Off" : "4,00V Aus"}
        </text>

        {points.length > 1 && (
          <>
            <polygon
              fill="url(#voltGrad)"
              points={`${mapX(0).toFixed(1)},${height - padY} ${polyline} ${mapX(
                points.length - 1
              ).toFixed(1)},${height - padY}`}
            />
            <polyline
              fill="none"
              stroke="#10b981"
              strokeWidth="2.5"
              strokeLinejoin="round"
              points={polyline}
            />
          </>
        )}

        {points.map((p, idx) => (
          <circle
            key={p.id}
            cx={mapX(idx)}
            cy={mapY(p.voltageMv!)}
            r={3.8}
            fill={p.isSimulated ? "#818cf8" : "#10b981"}
            stroke="#0a0c10"
            strokeWidth="1.5"
          >
            <title>{`${new Date(p.timestamp).toLocaleString(lang === "en" ? "en-US" : "de-DE")}: ${(
              p.voltageMv! / 1000
            ).toFixed(2)} V`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
};
