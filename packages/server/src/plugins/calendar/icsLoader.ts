import ical, { type VEvent } from "node-ical";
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
  timeZone: string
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
    const baseEnd = ev.end ? new Date(ev.end) : new Date(baseStart.getTime() + (isAllDay ? 86_400_000 : 3_600_000));
    const durationMs = Math.max(0, baseEnd.getTime() - baseStart.getTime());

    const pushOccurrence = (occStart: Date, occEnd: Date, overrideEvent?: Partial<VEvent>) => {
      const target = overrideEvent ?? ev;
      const summary = extractIcalStr(target.summary) || "Termin";
      const location = extractIcalStr(target.location) || undefined;
      const occAllDay = target.datetype === "date" || isAllDay;

      // For all-day events, iCal DTEND is exclusive (e.g., 2026-12-24 to 2026-12-25 means Dec 24 only).
      // Use target timezone because node-ical constructs VALUE=DATE in server local TZ (midnight CET = 23:00Z prev day).
      const startDateStr = toDateStrInTz(occStart, timeZone);
      const effectiveEnd =
        occAllDay && occEnd.getTime() > occStart.getTime()
          ? new Date(occEnd.getTime() - 1)
          : occEnd;
      const endDateStr = toDateStrInTz(effectiveEnd, timeZone);

      if (occEnd.getTime() < winStartMs || occStart.getTime() > winEndMs) return;

      items.push({
        id: `${source.name}-${target.uid ?? key}-${startDateStr}`,
        summary,
        location,
        calendarName: source.name,
        color: source.color,
        startDateStr,
        endDateStr,
        startTimeLabel: occAllDay ? "Ganztägig" : toTimeStrInTz(occStart, timeZone),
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
        if (ev.exdate && (ev.exdate[dateKey] || ev.exdate[dt.toISOString()])) {
          continue;
        }
        const override = ev.recurrences?.[dateKey] ?? ev.recurrences?.[dt.toISOString()];
        if (override && override.start) {
          const oStart = new Date(override.start as Date | string);
          const oEnd = override.end
            ? new Date(override.end as Date | string)
            : new Date(oStart.getTime() + durationMs);
          pushOccurrence(oStart, oEnd, override);
        } else {
          pushOccurrence(dt, new Date(dt.getTime() + durationMs));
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
  cacheRoot: string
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
        const parsed = parseIcsTextToEvents(icsText, src, windowStart, windowEnd, timeZone);
        allEvents.push(...parsed);
      } catch {
        // Skip broken calendar gracefully so others still render
      }
    })
  );

  return allEvents;
}
