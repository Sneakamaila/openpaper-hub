import type {
  DeviceTimelineDto,
  ScheduleRuleDto,
  TimelineSegment,
  TimelineWakeupPoint,
} from "@openpaper/shared";

export const MIN_SLEEP_SECONDS = 60;
export const MAX_SLEEP_SECONDS = 86400;

export interface ScheduleDeviceInput {
  ecoModeEnabled: boolean;
  ecoVoltageMv: number;
  ecoMultiplier: number;
  lastVoltageMv: number | null;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  defaultIntervalSec: number;
  pinnedModuleInstanceId: string | null;
  pinnedUntil: string | null;
}

export interface LocalClockParts {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number; // 0 = Sun ... 6 = Sat
  hour: number;
  minute: number;
  second: number;
  minuteOfDay: number;
  dateStr: string;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    formatterCache.set(timeZone, fmt);
  }
  return fmt;
}

export function getLocalClockParts(date: Date, timeZone: string): LocalClockParts {
  const parts = getFormatter(timeZone).formatToParts(date);
  let year = 1970;
  let month = 1;
  let day = 1;
  let dayOfWeek = 0;
  let hour = 0;
  let minute = 0;
  let second = 0;

  for (const p of parts) {
    switch (p.type) {
      case "year":
        year = Number(p.value);
        break;
      case "month":
        month = Number(p.value);
        break;
      case "day":
        day = Number(p.value);
        break;
      case "weekday":
        dayOfWeek = WEEKDAY_MAP[p.value] ?? 0;
        break;
      case "hour": {
        const h = Number(p.value);
        hour = h === 24 ? 0 : h;
        break;
      }
      case "minute":
        minute = Number(p.value);
        break;
      case "second":
        second = Number(p.value);
        break;
    }
  }

  return {
    year,
    month,
    day,
    dayOfWeek,
    hour,
    minute,
    second,
    minuteOfDay: hour * 60 + minute,
    dateStr: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
  };
}

export function parseTimeMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  if (h === 24 && m === 0) return 1440;
  return Math.max(0, Math.min(1439, h * 60 + m));
}

export function isMinuteInQuietHours(
  minuteOfDay: number,
  quietStartMin: number,
  quietEndMin: number
): boolean {
  if (quietStartMin === quietEndMin) return false;
  if (quietStartMin < quietEndMin) {
    return minuteOfDay >= quietStartMin && minuteOfDay < quietEndMin;
  }
  // Overnight span e.g. 22:30 (1350) -> 06:45 (405)
  return minuteOfDay >= quietStartMin || minuteOfDay < quietEndMin;
}

function doesRuleMatchAt(rule: ScheduleRuleDto, local: LocalClockParts): boolean {
  if (!rule.enabled) return false;
  if (!rule.daysOfWeek.includes(local.dayOfWeek)) return false;

  const startMin = parseTimeMinutes(rule.startTime);
  const endMin = parseTimeMinutes(rule.endTime);

  if (startMin === 0 && endMin === 1440) return true;
  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return local.minuteOfDay >= startMin && local.minuteOfDay < endMin;
  }
  return local.minuteOfDay >= startMin || local.minuteOfDay < endMin;
}

export function isEcoModeActive(device: ScheduleDeviceInput): boolean {
  return (
    device.ecoModeEnabled &&
    device.lastVoltageMv !== null &&
    device.lastVoltageMv > 500 &&
    device.lastVoltageMv <= device.ecoVoltageMv
  );
}

export interface ActiveScheduleSelection {
  moduleInstanceId: string | null;
  moduleName: string | null;
  ruleName: string;
  rulePriority: number;
  baseIntervalSeconds: number;
  effectiveIntervalSeconds: number;
  ecoActive: boolean;
  isPinned: boolean;
}

export function resolveActiveSchedule(
  device: ScheduleDeviceInput,
  rules: ScheduleRuleDto[],
  now: Date,
  timeZone: string,
  pinnedModuleName?: string | null
): ActiveScheduleSelection {
  const ecoActive = isEcoModeActive(device);
  const local = getLocalClockParts(now, timeZone);

  const pinValid =
    Boolean(device.pinnedModuleInstanceId) &&
    (device.pinnedUntil === null || new Date(device.pinnedUntil).getTime() > now.getTime());

  const matching = rules
    .filter((r) => doesRuleMatchAt(r, local))
    .sort((a, b) => b.priority - a.priority || a.intervalSeconds - b.intervalSeconds);

  const topRule = matching[0] ?? null;

  if (pinValid && device.pinnedModuleInstanceId) {
    const base = topRule?.intervalSeconds ?? device.defaultIntervalSec;
    const effective = ecoActive ? Math.round(base * device.ecoMultiplier) : base;
    return {
      moduleInstanceId: device.pinnedModuleInstanceId,
      moduleName: pinnedModuleName ?? "Angepinntes Modul",
      ruleName: "Manuell angepinnt",
      rulePriority: 9999,
      baseIntervalSeconds: base,
      effectiveIntervalSeconds: Math.max(MIN_SLEEP_SECONDS, Math.min(MAX_SLEEP_SECONDS, effective)),
      ecoActive,
      isPinned: true,
    };
  }

  if (topRule) {
    const effective = ecoActive
      ? Math.round(topRule.intervalSeconds * device.ecoMultiplier)
      : topRule.intervalSeconds;
    return {
      moduleInstanceId: topRule.moduleInstanceId,
      moduleName: topRule.moduleName ?? null,
      ruleName: topRule.name,
      rulePriority: topRule.priority,
      baseIntervalSeconds: topRule.intervalSeconds,
      effectiveIntervalSeconds: Math.max(MIN_SLEEP_SECONDS, Math.min(MAX_SLEEP_SECONDS, effective)),
      ecoActive,
      isPinned: false,
    };
  }

  const effective = ecoActive
    ? Math.round(device.defaultIntervalSec * device.ecoMultiplier)
    : device.defaultIntervalSec;
  return {
    moduleInstanceId: null,
    moduleName: null,
    ruleName: "Standard-Intervall",
    rulePriority: 0,
    baseIntervalSeconds: device.defaultIntervalSec,
    effectiveIntervalSeconds: Math.max(MIN_SLEEP_SECONDS, Math.min(MAX_SLEEP_SECONDS, effective)),
    ecoActive,
    isPinned: false,
  };
}

/**
 * Finds the next rule transition boundary (startTime or endTime of any enabled rule)
 * strictly after `now` up to `limitMs`, so high-priority morning windows wake on time.
 */
function findNextRuleTransitionMs(
  rules: ScheduleRuleDto[],
  now: Date,
  limitMs: number,
  timeZone: string,
  currentSelection: ActiveScheduleSelection
): number | null {
  const nowMs = now.getTime();
  const enabledRules = rules.filter((r) => r.enabled);
  if (enabledRules.length === 0) return null;

  // Step through candidate minute-of-day transitions on today and tomorrow
  let earliestMs: number | null = null;
  const maxMinutesAhead = Math.min(1440, Math.ceil((limitMs - nowMs) / 60_000));

  for (let deltaMin = 1; deltaMin <= maxMinutesAhead; deltaMin++) {
    const probeDate = new Date(nowMs + deltaMin * 60_000);
    const local = getLocalClockParts(probeDate, timeZone);

    // Check if any rule starts or stops at this exact minute, OR top matching rule changes
    const matching = enabledRules
      .filter((r) => doesRuleMatchAt(r, local))
      .sort((a, b) => b.priority - a.priority || a.intervalSeconds - b.intervalSeconds);
    const nextTop = matching[0] ?? null;

    const changed =
      !currentSelection.isPinned &&
      (nextTop?.moduleInstanceId !== currentSelection.moduleInstanceId ||
        nextTop?.priority !== currentSelection.rulePriority);

    if (changed) {
      // Align cleanly to the start of that local minute (+5s margin)
      const alignedMs = probeDate.getTime() - local.second * 1000 + 5_000;
      if (alignedMs - nowMs >= MIN_SLEEP_SECONDS * 1000 && alignedMs < limitMs) {
        earliestMs = alignedMs;
      }
      break;
    }
  }

  return earliestMs;
}

/**
 * Advances a UTC timestamp out of quiet hours to `quietEnd` (+10s safety margin),
 * handling overnight spans and DST boundaries cleanly.
 */
function advancePastQuietHours(
  targetMs: number,
  quietStartMin: number,
  quietEndMin: number,
  timeZone: string
): number {
  let local = getLocalClockParts(new Date(targetMs), timeZone);
  if (!isMinuteInQuietHours(local.minuteOfDay, quietStartMin, quietEndMin)) {
    return targetMs;
  }

  let deltaMin: number;
  if (local.minuteOfDay < quietEndMin) {
    deltaMin = quietEndMin - local.minuteOfDay;
  } else {
    deltaMin = 1440 - local.minuteOfDay + quietEndMin;
  }

  // Jump approximately, then fine-tune against DST shifts
  let jumpedMs = targetMs + deltaMin * 60_000 - local.second * 1000 + 10_000;
  local = getLocalClockParts(new Date(jumpedMs), timeZone);
  const diff = quietEndMin - local.minuteOfDay;
  if (Math.abs(diff) > 0 && Math.abs(diff) <= 120) {
    jumpedMs += diff * 60_000;
  }
  return jumpedMs;
}

export interface NextWakeupPlan {
  selection: ActiveScheduleSelection;
  sleepSeconds: number;
  nextWakeAt: Date;
  skippedQuietHours: boolean;
}

export function calculateNextWakeup(
  device: ScheduleDeviceInput,
  rules: ScheduleRuleDto[],
  now: Date,
  timeZone: string,
  pinnedModuleName?: string | null
): NextWakeupPlan {
  const nowMs = now.getTime();
  const selection = resolveActiveSchedule(device, rules, now, timeZone, pinnedModuleName);

  let targetMs = nowMs + selection.effectiveIntervalSeconds * 1000;

  // Clamp to pin expiry if a temporary pin expires earlier
  if (selection.isPinned && device.pinnedUntil) {
    const pinEndMs = new Date(device.pinnedUntil).getTime() + 5_000;
    if (pinEndMs - nowMs >= MIN_SLEEP_SECONDS * 1000 && pinEndMs < targetMs) {
      targetMs = pinEndMs;
    }
  }

  // Clamp to next schedule rule transition so morning commute rules wake on time
  const nextRuleBoundary = findNextRuleTransitionMs(rules, now, targetMs, timeZone, selection);
  if (nextRuleBoundary !== null && nextRuleBoundary < targetMs) {
    targetMs = nextRuleBoundary;
  }

  let skippedQuietHours = false;
  if (device.quietHoursEnabled) {
    const quietStartMin = parseTimeMinutes(device.quietStart);
    const quietEndMin = parseTimeMinutes(device.quietEnd);
    const adjustedMs = advancePastQuietHours(targetMs, quietStartMin, quietEndMin, timeZone);
    if (adjustedMs !== targetMs) {
      skippedQuietHours = true;
      targetMs = adjustedMs;
    }
  }

  const rawSeconds = Math.round((targetMs - nowMs) / 1000);
  const sleepSeconds = Math.max(MIN_SLEEP_SECONDS, Math.min(MAX_SLEEP_SECONDS, rawSeconds));

  return {
    selection,
    sleepSeconds,
    nextWakeAt: new Date(nowMs + sleepSeconds * 1000),
    skippedQuietHours,
  };
}

/**
 * Simulates a 24-hour local day timeline for UI visualization and daily battery budget estimation.
 */
export function simulate24HourTimeline(
  device: ScheduleDeviceInput,
  rules: ScheduleRuleDto[],
  referenceDate: Date,
  timeZone: string
): DeviceTimelineDto {
  const refLocal = getLocalClockParts(referenceDate, timeZone);
  // Find midnight 00:00 of refLocal in UTC
  const startOfDayGuess = new Date(
    referenceDate.getTime() - (refLocal.minuteOfDay * 60 + refLocal.second) * 1000
  );
  const dayStartLocal = getLocalClockParts(startOfDayGuess, timeZone);
  const dayStartMs = startOfDayGuess.getTime() - (dayStartLocal.minuteOfDay * 60 + dayStartLocal.second) * 1000;
  const dayEndMs = dayStartMs + 24 * 60 * 60 * 1000;

  const quietStartMin = parseTimeMinutes(device.quietStart);
  const quietEndMin = parseTimeMinutes(device.quietEnd);

  // Build 1-minute resolution segments for the day
  const segments: TimelineSegment[] = [];
  for (let m = 0; m < 1440; m++) {
    const probe = new Date(dayStartMs + m * 60_000);
    const inQuiet =
      device.quietHoursEnabled && isMinuteInQuietHours(m, quietStartMin, quietEndMin);

    let type: TimelineSegment["type"] = "idle";
    let label = "Leerlauf";
    let moduleInstanceId: string | undefined;
    let priority: number | undefined;

    if (inQuiet) {
      type = "quiet";
      label = "Nachtruhe";
    } else {
      const sel = resolveActiveSchedule(
        { ...device, pinnedModuleInstanceId: null, pinnedUntil: null },
        rules,
        probe,
        timeZone
      );
      if (sel.moduleInstanceId) {
        type = "rule";
        label = sel.ruleName;
        moduleInstanceId = sel.moduleInstanceId;
        priority = sel.rulePriority;
      }
    }

    const last = segments[segments.length - 1];
    if (
      last &&
      last.type === type &&
      last.label === label &&
      last.moduleInstanceId === moduleInstanceId
    ) {
      last.endMinute = m + 1;
    } else {
      segments.push({
        startMinute: m,
        endMinute: m + 1,
        type,
        label,
        moduleInstanceId,
        priority,
      });
    }
  }

  // Walk wakeups starting from 00:00 across the 24h day
  const wakeups: TimelineWakeupPoint[] = [];
  const simDevice: ScheduleDeviceInput = {
    ...device,
    pinnedModuleInstanceId: null,
    pinnedUntil: null,
  };

  let cursorMs = dayStartMs;
  if (device.quietHoursEnabled) {
    cursorMs = advancePastQuietHours(cursorMs, quietStartMin, quietEndMin, timeZone);
  }

  let guard = 0;
  while (cursorMs < dayEndMs && guard < 1500) {
    guard++;
    const cursorDate = new Date(cursorMs);
    const local = getLocalClockParts(cursorDate, timeZone);
    const plan = calculateNextWakeup(simDevice, rules, cursorDate, timeZone);

    if (plan.selection.moduleInstanceId) {
      wakeups.push({
        timestamp: cursorDate.toISOString(),
        minuteOfDay: local.minuteOfDay,
        ruleName: plan.selection.ruleName,
        moduleInstanceId: plan.selection.moduleInstanceId,
        sleepSecondsAfter: plan.sleepSeconds,
        inEcoMode: plan.selection.ecoActive,
      });
    }

    cursorMs += plan.sleepSeconds * 1000;
  }

  return {
    date: refLocal.dateStr,
    timezone: timeZone,
    dailyWakeups: wakeups.length,
    ecoActive: isEcoModeActive(device),
    segments,
    wakeups,
  };
}
