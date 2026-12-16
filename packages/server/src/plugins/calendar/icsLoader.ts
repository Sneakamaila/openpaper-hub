import ical, { type VEvent } from "node-ical";
import type { AppLanguage } from "@openpaper/shared";
import { cachedPluginData, fetchTextWithTimeout } from "../utils/httpCache.js";

export type CalendarAccentColor = "blue" | "red" | "green" | "yellow";

export const CALENDAR_HEX: Record<CalendarAccentColor, { bg: string; fg: string }> = {
  blue: { bg: "#0000FF", fg: "#FFFFFF" },
  red: { bg: "#FF0000", fg: "#FFFFFF" },
  green: { bg: "#00FF00", fg: "#000000" },
  yellow: { bg: "#FFFF00", fg: "#000000" },
};

export interface CalendarEventItem {
  id: string;
  summary: string;
  location?: string;
  calendarName: string;
  color: CalendarAccentColor;
  startDateStr: string; // YYYY-MM-DD in target timezone
  endDateStr: string; // inclusive YYYY-MM-DD in target timezone
  startTimeLabel: string; // HH:MM or "Ganztägig"
  isAllDay: boolean;
  sortKey: number;
}

export interface CalendarSourceConfig {
  name: string;
  url: string;
  color: CalendarAccentColor;
}

function toDateStrInTz(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  let y = "1970";
  let m = "01";
  let d = "01";
  for (const p of parts) {
    if (p.type === "year") y = p.value;
    if (p.type === "month") m = p.value;
    if (p.type === "day") d = p.value;
  }
  return `${y}-${m}-${d}`;
}

function toLocalDateStr(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toTimeStrInTz(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("de-DE", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function normalizeFeedUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("webcal://")) {
    return "https://" + trimmed.slice("webcal://".length);
  }
  return trimmed;
}

function extractIcalStr(val: unknown): string {
  if (typeof val === "string") return val.trim();
  if (val && typeof val === "object" && "val" in val && typeof (val as { val: unknown }).val === "string") {
    return (val as { val: string }).val.trim();
  }
  return "";
}

export function parseIcsTextToEvents(
  icsText: string,
  source: CalendarSourceConfig,
  windowStart: Date,
  windowEnd: Date,
  timeZone: string,
  lang: AppLanguage = "de"
): CalendarEventItem[] {
  const parsed = ical.sync.parseICS(icsText);
  const items: CalendarEventItem[] = [];
  const winStartMs = windowStart.getTime();
  const winEndMs = windowEnd.getTime();

  for (const key of Object.keys(parsed)) {
    const comp = parsed[key];
    if (!comp || comp.type !== "VEVENT") continue;
    const ev = comp as VEvent;
    if (!ev.start) continue;

    const isAllDay = ev.datetype === "date";
    const baseStart = new Date(ev.start);
    const baseEnd = ev.end
      ? new Date(ev.end)
      : isAllDay
        ? new Date(baseStart.getFullYear(), baseStart.getMonth(), baseStart.getDate() + 1)
        : new Date(baseStart.getTime() + 3_600_000);
    const durationMs = Math.max(0, baseEnd.getTime() - baseStart.getTime());
    const allDaySpanDays = isAllDay
      ? Math.max(
          1,
          Math.round(
            (Date.UTC(baseEnd.getFullYear(), baseEnd.getMonth(), baseEnd.getDate()) -
              Date.UTC(baseStart.getFullYear(), baseStart.getMonth(), baseStart.getDate())) /
              86_400_000
          )
        )
      : 0;

    const pushOccurrence = (occStart: Date, occEnd: Date, overrideEvent?: Partial<VEvent>) => {
      const target = overrideEvent ?? ev;
      const summary = extractIcalStr(target.summary) || (lang === "en" ? "Event" : "Termin");
      const location = extractIcalStr(target.location) || undefined;
      const occAllDay = target.datetype === "date" || isAllDay;

      // node-ical constructs floating VALUE=DATE dates at OS-local midnight regardless of host TZ,
      // so reading OS-local calendar fields keeps all-day dates invariant across host TZ vs target timeZone,
      // and subtracting 1 ms from exclusive DTEND always lands on 23:59:59.999 of the inclusive final local day.
      const startDateStr = occAllDay ? toLocalDateStr(occStart) : toDateStrInTz(occStart, timeZone);
      const effectiveEnd =
        occAllDay && occEnd.getTime() > occStart.getTime()
          ? new Date(occEnd.getTime() - 1)
          : occEnd;
      const endDateStr = occAllDay ? toLocalDateStr(effectiveEnd) : toDateStrInTz(effectiveEnd, timeZone);

      if (occEnd.getTime() < winStartMs || occStart.getTime() > winEndMs) return;

      items.push({
        id: `${source.name}-${target.uid ?? key}-${startDateStr}`,
        summary,
        location,
        calendarName: source.name,
        color: source.color,
        startDateStr,
        endDateStr,
        startTimeLabel: occAllDay
          ? lang === "en"
            ? "All day"
            : "Ganztägig"
          : toTimeStrInTz(occStart, timeZone),
        isAllDay: occAllDay,
        sortKey: occAllDay ? -1 : occStart.getTime(),
      });
    };

    if (ev.rrule) {
      // Expand recurring events inside [windowStart - 24h, windowEnd]
      const searchStart = new Date(winStartMs - 86_400_000);
      const dates = ev.rrule.between(searchStart, windowEnd, true);
      for (const dt of dates) {
        const dateKey = dt.toISOString().slice(0, 10);
        const localDateKey = toLocalDateStr(dt);
        if (ev.exdate && (ev.exdate[dateKey] || ev.exdate[localDateKey] || ev.exdate[dt.toISOString()])) {
          continue;
        }
        const override = ev.recurrences?.[dateKey] ?? ev.recurrences?.[localDateKey] ?? ev.recurrences?.[dt.toISOString()];
        if (override && override.start) {
          const oStart = new Date(override.start as Date | string);
          const oAllDay = override.datetype === "date" || isAllDay;
          const oEnd = override.end
            ? new Date(override.end as Date | string)
            : oAllDay
              ? new Date(oStart.getFullYear(), oStart.getMonth(), oStart.getDate() + Math.max(1, allDaySpanDays))
              : new Date(oStart.getTime() + durationMs);
          pushOccurrence(oStart, oEnd, override);
        } else {
          const occEnd = isAllDay
            ? new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + allDaySpanDays)
            : new Date(dt.getTime() + durationMs);
          pushOccurrence(dt, occEnd);
        }
      }
    } else {
      pushOccurrence(baseStart, baseEnd);
    }
  }

  return items;
}

export async function loadCalendarSources(
  sources: CalendarSourceConfig[],
  windowStart: Date,
  windowEnd: Date,
  timeZone: string,
  cacheRoot: string,
  lang: AppLanguage = "de"
): Promise<CalendarEventItem[]> {
  const validSources = sources.filter((s) => s.url.trim().length > 0);
  const allEvents: CalendarEventItem[] = [];

  await Promise.all(
    validSources.map(async (src) => {
      const url = normalizeFeedUrl(src.url);
      if (!url.startsWith("http://") && !url.startsWith("https://")) return;

      try {
        const { data: icsText } = await cachedPluginData<string>(
          cacheRoot,
          `ics-${url}`,
          15 * 60 * 1000,
          () => fetchTextWithTimeout(url, 15_000, "text/calendar, text/plain")
        );
        const parsed = parseIcsTextToEvents(icsText, src, windowStart, windowEnd, timeZone, lang);
        allEvents.push(...parsed);
      } catch {
        // Skip broken calendar gracefully so others still render
      }
    })
  );

  return allEvents;
}
