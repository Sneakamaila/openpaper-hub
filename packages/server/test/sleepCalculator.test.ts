import { describe, expect, it } from "vitest";
import type { ScheduleRuleDto } from "@openpaper/shared";
import {
  calculateNextWakeup,
  getLocalClockParts,
  simulate24HourTimeline,
  type ScheduleDeviceInput,
} from "../src/scheduler/sleepCalculator.js";

const TZ = "Europe/Berlin";

function makeDevice(overrides: Partial<ScheduleDeviceInput> = {}): ScheduleDeviceInput {
  return {
    ecoModeEnabled: true,
    ecoVoltageMv: 4550,
    ecoMultiplier: 2,
    lastVoltageMv: 5050,
    quietHoursEnabled: true,
    quietStart: "22:30",
    quietEnd: "06:45",
    defaultIntervalSec: 3600,
    pinnedModuleInstanceId: null,
    pinnedUntil: null,
    ...overrides,
  };
}

function makeRule(overrides: Partial<ScheduleRuleDto> = {}): ScheduleRuleDto {
  return {
    id: "r1",
    deviceId: "d1",
    name: "Slideshow",
    moduleInstanceId: "m1",
    moduleName: "Slideshow",
    priority: 10,
    enabled: true,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    startTime: "00:00",
    endTime: "24:00",
    intervalSeconds: 3600,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("sleepCalculator", () => {
  it("jumps over overnight quiet hours to quietEnd in Europe/Berlin", () => {
    const dev = makeDevice();
    const rules = [makeRule()];
    // Dec 16 2026 22:15 CET (UTC+1) -> 21:15:00Z. +1h would be 23:15 CET (in quiet hours 22:30-06:45)
    const now = new Date("2026-12-16T21:15:00.000Z");
    const plan = calculateNextWakeup(dev, rules, now, TZ);

    expect(plan.skippedQuietHours).toBe(true);
    const nextLocal = getLocalClockParts(plan.nextWakeAt, TZ);
    expect(nextLocal.hour).toBe(6);
    expect(nextLocal.minute).toBe(45);
    expect(plan.sleepSeconds).toBeGreaterThanOrEqual(8 * 3600);
    expect(plan.sleepSeconds).toBeLessThanOrEqual(86400);
  });

  it("clamps wakeup to next higher-priority rule transition boundary", () => {
    const dev = makeDevice({ quietHoursEnabled: false });
    const rules = [
      makeRule({ id: "base", name: "Slideshow", moduleInstanceId: "m1", priority: 10, intervalSeconds: 3600 }),
      makeRule({
        id: "commute",
        name: "Arbeitsweg",
        moduleInstanceId: "m2",
        priority: 50,
        startTime: "06:45",
        endTime: "08:00",
        intervalSeconds: 300,
      }),
    ];

    // 06:20 CET -> 05:20:00Z; base 1h would sleep to 07:20, missing 06:45 start!
    const now = new Date("2026-12-16T05:20:00.000Z");
    const plan = calculateNextWakeup(dev, rules, now, TZ);

    expect(plan.selection.moduleInstanceId).toBe("m1");
    const nextLocal = getLocalClockParts(plan.nextWakeAt, TZ);
    expect(nextLocal.hour).toBe(6);
    expect(nextLocal.minute).toBe(45);
  });

  it("multiplies sleep interval in Eco-Mode when voltage drops below threshold", () => {
    const dev = makeDevice({
      quietHoursEnabled: false,
      lastVoltageMv: 4400,
      ecoVoltageMv: 4550,
      ecoMultiplier: 2,
    });
    const rules = [makeRule({ intervalSeconds: 1800 })];
    const now = new Date("2026-12-16T11:00:00.000Z");

    const plan = calculateNextWakeup(dev, rules, now, TZ);
    expect(plan.selection.ecoActive).toBe(true);
    expect(plan.sleepSeconds).toBe(3600);
  });

  it("simulates accurate 24h wakeup timeline with quiet hours", () => {
    const dev = makeDevice({ quietStart: "22:00", quietEnd: "07:00" });
    const rules = [makeRule({ intervalSeconds: 3600 })];
    const timeline = simulate24HourTimeline(
      dev,
      rules,
      new Date("2026-12-16T12:00:00.000Z"),
      TZ
    );

    // Active window 07:00..22:00 = 15 hours -> 15 wakeups (07:00 .. 21:00 inclusive)
    expect(timeline.dailyWakeups).toBe(15);
    expect(timeline.segments.some((s) => s.type === "quiet")).toBe(true);
  });
});
