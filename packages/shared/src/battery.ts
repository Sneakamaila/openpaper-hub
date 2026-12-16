import { z } from "zod";

export const BatteryChemistrySchema = z.enum(["nimh", "alkaline"]);
export type BatteryChemistry = z.infer<typeof BatteryChemistrySchema>;

export type BatteryHealth = "good" | "low" | "critical" | "cutoff" | "unknown";

export interface BatteryEstimate {
  voltageMv: number | null;
  percent: number | null;
  health: BatteryHealth;
  estimatedDaysRemaining: number | null;
  ecoModeRecommended: boolean;
}

/**
 * Firmware cuts off updates below 4000 mV when running on battery (`BAT_OFF_VALUE = 4000`).
 */
export const BATTERY_CUTOFF_MV = 4000;

const NIMH_CURVE: ReadonlyArray<readonly [number, number]> = [
  [5400, 100],
  [5100, 85],
  [4950, 60],
  [4800, 35],
  [4600, 15],
  [4300, 5],
  [4000, 0],
];

const ALKALINE_CURVE: ReadonlyArray<readonly [number, number]> = [
  [6200, 100],
  [5600, 75],
  [5200, 50],
  [4800, 25],
  [4400, 10],
  [4000, 0],
];

function interpolateCurve(voltageMv: number, curve: ReadonlyArray<readonly [number, number]>): number {
  const first = curve[0]!;
  const last = curve[curve.length - 1]!;
  if (voltageMv >= first[0]) return 100;
  if (voltageMv <= last[0]) return 0;

  for (let i = 0; i < curve.length - 1; i++) {
    const [vHigh, pHigh] = curve[i]!;
    const [vLow, pLow] = curve[i + 1]!;
    if (voltageMv <= vHigh && voltageMv >= vLow) {
      const ratio = (voltageMv - vLow) / (vHigh - vLow);
      return Math.round(pLow + ratio * (pHigh - pLow));
    }
  }
  return 0;
}

/**
 * Estimates battery percentage, health state, and remaining days for 4xAA NiMH or Alkaline cells.
 * Assumes ~180 days at 1 wakeup/day with conservative deep-sleep overhead scaling.
 */
export function estimateBatteryStatus(
  voltageMv: number | null | undefined,
  chemistry: BatteryChemistry,
  wakeupsPerDay: number,
  ecoVoltageMv = 4550
): BatteryEstimate {
  if (voltageMv == null || voltageMv <= 500) {
    return {
      voltageMv: voltageMv ?? null,
      percent: null,
      health: "unknown",
      estimatedDaysRemaining: null,
      ecoModeRecommended: false,
    };
  }

  const curve = chemistry === "nimh" ? NIMH_CURVE : ALKALINE_CURVE;
  const percent = interpolateCurve(voltageMv, curve);

  let health: BatteryHealth = "good";
  if (voltageMv <= BATTERY_CUTOFF_MV) {
    health = "cutoff";
  } else if (voltageMv <= 4300 || percent <= 10) {
    health = "critical";
  } else if (voltageMv <= ecoVoltageMv || percent <= 25) {
    health = "low";
  }

  // Empirical energy budget for 4xAA cells on ESP32-C6 + Spectra 6 13.3" E-Ink:
  // Full pack supports roughly 260 full HTTP+display wake cycles or ~220 days standby baseline.
  const effectiveWakeups = Math.max(0.5, wakeupsPerDay);
  const fullPackDays = Math.min(210, Math.round(260 / effectiveWakeups + 45 / (1 + effectiveWakeups * 0.15)));
  const estimatedDaysRemaining = Math.max(0, Math.round((fullPackDays * percent) / 100));

  return {
    voltageMv,
    percent,
    health,
    estimatedDaysRemaining,
    ecoModeRecommended: voltageMv <= ecoVoltageMv,
  };
}
