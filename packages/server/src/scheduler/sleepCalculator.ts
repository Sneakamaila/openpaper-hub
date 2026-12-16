import type {
  DeviceActiveRotationDto,
  DeviceTimelineDto,
  ScheduleRuleDto,
  TimelineSegment,
  TimelineWakeupPoint,
} from "@openpaper/shared";

export const MIN_SLEEP_SECONDS = 60;
export const MAX_SLEEP_SECONDS = 86400;

function fnv1a32(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rawShufflePermutation(ruleId: string, length: number, cycle: number): number[] {
  const indices = Array.from({ length }, (_, i) => i);
  const rng = mulberry32(fnv1a32(`${ruleId}:${cycle}:${length}`));
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j]!, indices[i]!];
  }
  return indices;
}

function getCyclePermutation(ruleId: string, ids: string[], cycle: number): number[] {
  const n = ids.length;
  if (cycle <= 0 || n <= 1) {
    return rawShufflePermutation(ruleId, n, Math.max(0, cycle));
  }

  const hasDistinctChoices = new Set(ids).size > 1;
  const startCycle = Math.max(0, cycle - 8);
  let prevLastId: string | null = null;
  let currentOrder = rawShufflePermutation(ruleId, n, startCycle);

  for (let c = startCycle; c <= cycle; c++) {
    const order = rawShufflePermutation(ruleId, n, c);
    if (c > 0 && hasDistinctChoices && prevLastId !== null && ids[order[0]!] === prevLastId) {
      let swapIdx = -1;
      for (let k = 1; k < n - 1; k++) {
        if (ids[order[k]!] !== prevLastId) {
          swapIdx = k;
          break;
        }
      }
      if (swapIdx === -1 && ids[order[n - 1]!] !== prevLastId) {
        swapIdx = n - 1;
      }
      if (swapIdx > 0) {
        [order[0], order[swapIdx]] = [order[swapIdx]!, order[0]!];
      }
    }
    prevLastId = ids[order[n - 1]!] ?? null;
    currentOrder = order;
  }

  return currentOrder;
}

export function resolveRuleModuleAtStep(
  rule: ScheduleRuleDto,
  step: number
): {
  moduleInstanceId: string;
  moduleName: string | null;
  currentIndex: number;
  totalModules: number;
  nextModuleInstanceId: string;
  nextModuleName: string;
} {
  const ids =
    rule.moduleInstanceIds && rule.moduleInstanceIds.length > 0
      ? rule.moduleInstanceIds
      : [rule.moduleInstanceId];
  const n = ids.length;
  const safeStep = Math.max(0, Math.floor(step));

  const nameAtPos = (pos: number): string =>
    rule.modules?.[pos]?.name ?? rule.moduleName ?? ids[pos]!;

  if (n === 1) {
    return {
      moduleInstanceId: ids[0]!,
      moduleName: nameAtPos(0),
      currentIndex: 0,
      totalModules: 1,
      nextModuleInstanceId: ids[0]!,
      nextModuleName: nameAtPos(0),
    };
  }

  const pickAt = (targetStep: number): { id: string; name: string } => {
    if (rule.rotationMode === "shuffle") {
      const cycle = Math.floor(targetStep / n);
      const offset = targetStep % n;
      const order = getCyclePermutation(rule.id, ids, cycle);
      const pos = order[offset]!;
      return { id: ids[pos]!, name: nameAtPos(pos) };
    }
    const pos = targetStep % n;
    return { id: ids[pos]!, name: nameAtPos(pos) };
  };

  const cur = pickAt(safeStep);
  const nxt = pickAt(safeStep + 1);

  return {
    moduleInstanceId: cur.id,
    moduleName: cur.name,
    currentIndex: safeStep % n,
    totalModules: n,
    nextModuleInstanceId: nxt.id,
    nextModuleName: nxt.name,
  };
}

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
  ruleId: string | null;
  moduleInstanceId: string | null;
  moduleName: string | null;
  ruleName: string;
  rulePriority: number;
  baseIntervalSeconds: number;
  effectiveIntervalSeconds: number;
  ecoActive: boolean;
  isPinned: boolean;
  rotation: DeviceActiveRotationDto | null;
  rotationLastServedAt: string | null;
}

export function resolveActiveSchedule(
  device: ScheduleDeviceInput,
  rules: ScheduleRuleDto[],
  now: Date,
  timeZone: string,
  pinnedModuleName?: string | null,
  stepOverrides?: Map<string, number>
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
      ruleId: null,
      moduleInstanceId: device.pinnedModuleInstanceId,
      moduleName: pinnedModuleName ?? "Angepinntes Modul",
      ruleName: "Manuell angepinnt",
      rulePriority: 9999,
      baseIntervalSeconds: base,
      effectiveIntervalSeconds: Math.max(MIN_SLEEP_SECONDS, Math.min(MAX_SLEEP_SECONDS, effective)),
      ecoActive,
      isPinned: true,
      rotation: null,
      rotationLastServedAt: null,
    };
  }

  if (topRule) {
    const effective = ecoActive
      ? Math.round(topRule.intervalSeconds * device.ecoMultiplier)
      : topRule.intervalSeconds;
    const step = stepOverrides?.get(topRule.id) ?? topRule.rotationStep ?? 0;
    const resolved = resolveRuleModuleAtStep(topRule, step);
    const rotation: DeviceActiveRotationDto | null =
      resolved.totalModules > 1
        ? {
            ruleId: topRule.id,
            ruleName: topRule.name,
            mode: topRule.rotationMode ?? "sequential",
            currentIndex: resolved.currentIndex,
            totalModules: resolved.totalModules,
            nextModuleInstanceId: resolved.nextModuleInstanceId,
            nextModuleName: resolved.nextModuleName,
          }
        : null;

    return {
      ruleId: topRule.id,
      moduleInstanceId: resolved.moduleInstanceId,
      moduleName: resolved.moduleName,
      ruleName: topRule.name,
      rulePriority: topRule.priority,
      baseIntervalSeconds: topRule.intervalSeconds,
      effectiveIntervalSeconds: Math.max(MIN_SLEEP_SECONDS, Math.min(MAX_SLEEP_SECONDS, effective)),
      ecoActive,
      isPinned: false,
      rotation,
      rotationLastServedAt: topRule.rotationLastServedAt ?? null,
    };
  }

  const effective = ecoActive
    ? Math.round(device.defaultIntervalSec * device.ecoMultiplier)
    : device.defaultIntervalSec;
  return {
    ruleId: null,
    moduleInstanceId: null,
    moduleName: null,
    ruleName: "Standard-Intervall",
    rulePriority: 0,
    baseIntervalSeconds: device.defaultIntervalSec,
    effectiveIntervalSeconds: Math.max(MIN_SLEEP_SECONDS, Math.min(MAX_SLEEP_SECONDS, effective)),
    ecoActive,
    isPinned: false,
    rotation: null,
    rotationLastServedAt: null,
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
      (nextTop?.id !== currentSelection.ruleId ||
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
  pinnedModuleName?: string | null,
  stepOverrides?: Map<string, number>
): NextWakeupPlan {
  const nowMs = now.getTime();
  const selection = resolveActiveSchedule(
    device,
    rules,
    now,
    timeZone,
    pinnedModuleName,
    stepOverrides
  );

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

  // Walk wakeups first so rotation rules step deterministically across the simulated 24h day
  const wakeups: TimelineWakeupPoint[] = [];
  const simDevice: ScheduleDeviceInput = {
    ...device,
    pinnedModuleInstanceId: null,
    pinnedUntil: null,
  };

  const simSteps = new Map<string, number>();
  for (const r of rules) {
    simSteps.set(r.id, r.rotationStep ?? 0);
  }
  const wakeupEvents: Array<{ minuteOfDay: number; ruleId: string; stepUsed: number }> = [];

  let cursorMs = dayStartMs;
  if (device.quietHoursEnabled) {
    cursorMs = advancePastQuietHours(cursorMs, quietStartMin, quietEndMin, timeZone);
  }

  let guard = 0;
  while (cursorMs < dayEndMs && guard < 1500) {
    guard++;
    const cursorDate = new Date(cursorMs);
    const local = getLocalClockParts(cursorDate, timeZone);
    const plan = calculateNextWakeup(simDevice, rules, cursorDate, timeZone, undefined, simSteps);

    if (plan.selection.moduleInstanceId) {
      wakeups.push({
        timestamp: cursorDate.toISOString(),
        minuteOfDay: local.minuteOfDay,
        ruleName: plan.selection.ruleName,
        moduleInstanceId: plan.selection.moduleInstanceId,
        moduleName: plan.selection.moduleName ?? undefined,
        sleepSecondsAfter: plan.sleepSeconds,
        inEcoMode: plan.selection.ecoActive,
      });

      if (plan.selection.rotation && plan.selection.ruleId) {
        const curStep = simSteps.get(plan.selection.ruleId) ?? 0;
        wakeupEvents.push({
          minuteOfDay: local.minuteOfDay,
          ruleId: plan.selection.ruleId,
          stepUsed: curStep,
        });
        simSteps.set(plan.selection.ruleId, curStep + 1);
      }
    }

    cursorMs += plan.sleepSeconds * 1000;
  }

  // Build 1-minute resolution segments for the day, matching each active minute to the module shown on screen
  const displaySteps = new Map<string, number>();
  for (const r of rules) {
    displaySteps.set(r.id, r.rotationStep ?? 0);
  }
  let eventIdx = 0;

  const segments: TimelineSegment[] = [];
  for (let m = 0; m < 1440; m++) {
    while (eventIdx < wakeupEvents.length && wakeupEvents[eventIdx]!.minuteOfDay <= m) {
      const ev = wakeupEvents[eventIdx]!;
      displaySteps.set(ev.ruleId, ev.stepUsed);
      eventIdx++;
    }

    const probe = new Date(dayStartMs + m * 60_000);
    const inQuiet =
      device.quietHoursEnabled && isMinuteInQuietHours(m, quietStartMin, quietEndMin);

    let type: TimelineSegment["type"] = "idle";
    let label = "Leerlauf";
    let moduleInstanceId: string | undefined;
    let moduleName: string | undefined;
    let ruleName: string | undefined;
    let priority: number | undefined;

    if (inQuiet) {
      type = "quiet";
      label = "Nachtruhe";
    } else {
      const sel = resolveActiveSchedule(
        simDevice,
        rules,
        probe,
        timeZone,
        undefined,
        displaySteps
      );
      if (sel.moduleInstanceId) {
        type = "rule";
        moduleInstanceId = sel.moduleInstanceId;
        moduleName = sel.moduleName ?? undefined;
        ruleName = sel.ruleName;
        label = sel.rotation ? (sel.moduleName ?? sel.ruleName) : sel.ruleName;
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
        moduleName,
        ruleName,
        priority,
      });
    }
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
