import { z } from "zod";
import type { AppLanguage } from "@openpaper/shared";
import type { OpenPaperPlugin } from "../types.js";
import { escapeHtml, getIsoWeekNumber, truncateText } from "../utils/htmlHelpers.js";
import { getGermanHolidaysForYear, type BundeslandCode } from "./holidays.js";
import {
  CALENDAR_HEX,
  loadCalendarSources,
  type CalendarEventItem,
  type CalendarSourceConfig,
} from "./icsLoader.js";

const BUNDESLAND_OPTIONS = [
  { value: "DE-ALL", label: "Nur bundesweite Feiertage" },
  { value: "BW", label: "Baden-Württemberg" },
  { value: "BY", label: "Bayern" },
  { value: "BE", label: "Berlin" },
  { value: "BB", label: "Brandenburg" },
  { value: "HB", label: "Bremen" },
  { value: "HH", label: "Hamburg" },
  { value: "HE", label: "Hessen" },
  { value: "MV", label: "Mecklenburg-Vorpommern" },
  { value: "NI", label: "Niedersachsen" },
  { value: "NW", label: "Nordrhein-Westfalen" },
  { value: "RP", label: "Rheinland-Pfalz" },
  { value: "SL", label: "Saarland" },
  { value: "SN", label: "Sachsen" },
  { value: "ST", label: "Sachsen-Anhalt" },
  { value: "SH", label: "Schleswig-Holstein" },
  { value: "TH", label: "Thüringen" },
];

export const CalendarConfigSchema = z.object({
  title: z.string().min(1).max(60).default("Familienkalender"),
  viewMode: z.enum(["agenda", "month", "week"]).default("agenda"),
  daysAhead: z.number().int().min(3).max(31).default(14),
  showGermanHolidays: z.boolean().default(true),
  bundesland: z
    .enum([
      "DE-ALL",
      "BW",
      "BY",
      "BE",
      "BB",
      "HB",
      "HH",
      "HE",
      "MV",
      "NI",
      "NW",
      "RP",
      "SL",
      "SN",
      "ST",
      "SH",
      "TH",
    ])
    .default("DE-ALL"),
  cal1Name: z.string().max(40).default("Privat"),
  cal1Url: z.string().max(500).default(""),
  cal2Name: z.string().max(40).default("Arbeit"),
  cal2Url: z.string().max(500).default(""),
  cal3Name: z.string().max(40).default("Müllabfuhr"),
  cal3Url: z.string().max(500).default(""),
  cal4Name: z.string().max(40).default("Familie"),
  cal4Url: z.string().max(500).default(""),
});

export type CalendarConfig = z.infer<typeof CalendarConfigSchema>;

function getTodayPartsInTz(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  let y = 2026;
  let m = 1;
  let d = 1;
  for (const p of parts) {
    if (p.type === "year") y = Number(p.value);
    if (p.type === "month") m = Number(p.value);
    if (p.type === "day") d = Number(p.value);
  }
  return {
    year: y,
    month: m,
    day: d,
    dateStr: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
  };
}

function addDaysUtcStr(baseYmd: string, delta: number): string {
  const dt = new Date(`${baseYmd}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

function formatDayHeading(
  ymd: string,
  lang: AppLanguage = "de"
): { weekday: string; dayNum: string; monthShort: string } {
  const dt = new Date(`${ymd}T12:00:00Z`);
  const locale = lang === "en" ? "en-US" : "de-DE";
  return {
    weekday: new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" })
      .format(dt)
      .replace(/\.$/, ""),
    dayNum: String(dt.getUTCDate()).padStart(2, "0"),
    monthShort: new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" })
      .format(dt)
      .replace(/\.$/, ""),
  };
}

export const calendarPlugin: OpenPaperPlugin<CalendarConfig> = {
  manifest: {
    id: "calendar",
    name: "Kalender (iCal / ICS)",
    description:
      "Multi-Kalender Agenda-, Wochen- oder Monatsübersicht für Google, Apple iCloud, Nextcloud oder Abfallkalender inkl. deutscher Feiertage.",
    category: "info",
    icon: "CalendarDays",
    recommendedPreset: "editorial-crisp",
    supportsSync: false,
    groups: [
      { id: "view", label: "Ansicht & Titel" },
      {
        id: "calendarsMain",
        label: "Kalender-Quellen (iCal / ICS)",
        description:
          "Füge deine ICS-/webcal-Links hinzu (Google, Apple iCloud, Nextcloud). Alle URLs werden verschlüsselt gespeichert.",
      },
      {
        id: "calendarsMore",
        label: "Weitere Kalender 3 & 4",
        description: "Optionale Zusatz-Kalender in Grün und Gelb (z. B. Müllabfuhr oder Familie).",
        collapsible: true,
        activeKeys: ["cal3Url", "cal4Url"],
      },
      { id: "holidays", label: "Feiertage" },
    ],
    fields: [
      {
        key: "title",
        label: "Kalender-Titel",
        type: "text",
        group: "view",
        width: "half",
        defaultValue: "Familienkalender",
      },
      {
        key: "viewMode",
        label: "Ansicht",
        type: "select",
        group: "view",
        width: "half",
        defaultValue: "agenda",
        options: [
          { value: "agenda", label: "Agenda (Kommende Termine)" },
          { value: "month", label: "Monatskalender (Wandansicht)" },
          { value: "week", label: "7-Tage Wochenplan" },
        ],
      },
      {
        key: "daysAhead",
        label: "Vorschau-Zeitraum in Agenda (Tage)",
        type: "number",
        group: "view",
        width: "full",
        visibleWhen: [{ field: "viewMode", equals: "agenda" }],
        min: 3,
        max: 31,
        defaultValue: 14,
      },
      {
        key: "cal1Name",
        label: "Kalender 1 Name (Blau)",
        type: "text",
        group: "calendarsMain",
        width: "half",
        defaultValue: "Privat",
      },
      {
        key: "cal1Url",
        label: "Kalender 1 ICS-URL (verschlüsselt)",
        type: "secret",
        group: "calendarsMain",
        width: "half",
        placeholder: "https://... oder webcal://...",
      },
      {
        key: "cal2Name",
        label: "Kalender 2 Name (Rot)",
        type: "text",
        group: "calendarsMain",
        width: "half",
        defaultValue: "Arbeit",
      },
      {
        key: "cal2Url",
        label: "Kalender 2 ICS-URL (verschlüsselt)",
        type: "secret",
        group: "calendarsMain",
        width: "half",
      },
      {
        key: "cal3Name",
        label: "Kalender 3 Name (Grün)",
        type: "text",
        group: "calendarsMore",
        width: "half",
        defaultValue: "Müllabfuhr",
      },
      {
        key: "cal3Url",
        label: "Kalender 3 ICS-URL (verschlüsselt)",
        type: "secret",
        group: "calendarsMore",
        width: "half",
      },
      {
        key: "cal4Name",
        label: "Kalender 4 Name (Gelb)",
        type: "text",
        group: "calendarsMore",
        width: "half",
        defaultValue: "Familie",
      },
      {
        key: "cal4Url",
        label: "Kalender 4 ICS-URL (verschlüsselt)",
        type: "secret",
        group: "calendarsMore",
        width: "half",
      },
      {
        key: "showGermanHolidays",
        label: "Deutsche Feiertage einblenden",
        type: "boolean",
        group: "holidays",
        width: "full",
        defaultValue: true,
      },
      {
        key: "bundesland",
        label: "Bundesland für regionale Feiertage",
        type: "select",
        group: "holidays",
        width: "full",
        visibleWhen: [{ field: "showGermanHolidays", equals: true }],
        defaultValue: "DE-ALL",
        options: BUNDESLAND_OPTIONS,
      },
    ],
  },
  configSchema: CalendarConfigSchema,
  defaultConfig: CalendarConfigSchema.parse({}),

  async render(ctx) {
    const lang = ctx.language;
    const isEn = lang === "en";
    const locale = isEn ? "en-US" : "de-DE";
    const now = new Date();
    const today = getTodayPartsInTz(now, ctx.timezone);
    const isLandscape = ctx.logicalWidth > ctx.logicalHeight;
    const isSmall = Math.min(ctx.logicalWidth, ctx.logicalHeight) <= 500;
    const pad = isSmall ? 20 : 48;

    const mapCalName = (val: string | undefined, deDefault: string, enDefault: string, fallback: string) => {
      if (!val) return fallback;
      if (isEn && val === deDefault) return enDefault;
      return val;
    };

    const effectiveTitle =
      isEn && ctx.config.title === "Familienkalender" ? "Family Calendar" : ctx.config.title;

    const sources: CalendarSourceConfig[] = [
      {
        name: mapCalName(ctx.config.cal1Name, "Privat", "Personal", isEn ? "Calendar 1" : "Kalender 1"),
        url: ctx.config.cal1Url,
        color: "blue",
      },
      {
        name: mapCalName(ctx.config.cal2Name, "Arbeit", "Work", isEn ? "Calendar 2" : "Kalender 2"),
        url: ctx.config.cal2Url,
        color: "red",
      },
      {
        name: mapCalName(ctx.config.cal3Name, "Müllabfuhr", "Waste / Home", isEn ? "Calendar 3" : "Kalender 3"),
        url: ctx.config.cal3Url,
        color: "green",
      },
      {
        name: mapCalName(ctx.config.cal4Name, "Familie", "Family", isEn ? "Calendar 4" : "Kalender 4"),
        url: ctx.config.cal4Url,
        color: "yellow",
      },
    ];

    // Window spans entire month + daysAhead so all 3 viewModes have complete data
    const monthStart = `${today.year}-${String(today.month).padStart(2, "0")}-01`;
    const winStart = new Date(`${monthStart}T00:00:00Z`);
    winStart.setUTCDate(winStart.getUTCDate() - 7);
    const winEnd = new Date(now.getTime() + 45 * 86_400_000);

    const events = await loadCalendarSources(
      sources,
      winStart,
      winEnd,
      ctx.timezone,
      ctx.pluginCacheDir,
      lang
    );

    const holidayMap = new Map<string, string>();
    if (ctx.config.showGermanHolidays) {
      const years = [today.year, today.year + 1];
      for (const y of years) {
        for (const h of getGermanHolidaysForYear(y, ctx.config.bundesland as BundeslandCode, lang)) {
          holidayMap.set(h.dateStr, h.name);
        }
      }
    }

    const eventsOnDay = (ymd: string): CalendarEventItem[] =>
      events
        .filter((e) => e.startDateStr <= ymd && e.endDateStr >= ymd)
        .sort((a, b) => a.sortKey - b.sortKey);

    const weekdayLong = new Intl.DateTimeFormat(locale, {
      timeZone: ctx.timezone,
      weekday: "long",
    }).format(now);
    const monthYearStr = new Intl.DateTimeFormat(locale, {
      timeZone: ctx.timezone,
      month: "long",
      year: "numeric",
    }).format(now);
    const kw = getIsoWeekNumber(now, ctx.timezone);
    const weekPill = isEn ? `WK ${kw}` : `KW ${kw}`;

    const activeSources = sources.filter((s) => s.url.trim().length > 0);

    let bodyHtml = "";

    if (ctx.config.viewMode === "month") {
      const firstOfMonth = new Date(Date.UTC(today.year, today.month - 1, 1, 12, 0, 0));
      const firstDow = (firstOfMonth.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
      const daysInMonth = new Date(Date.UTC(today.year, today.month, 0)).getUTCDate();
      const totalCells = Math.ceil((firstDow + daysInMonth) / 7) * 7;
      const numRows = totalCells / 7;

      const cells: string[] = [];
      for (let i = 0; i < totalCells; i++) {
        const dayOffset = i - firstDow + 1;
        const cellDate = new Date(Date.UTC(today.year, today.month - 1, dayOffset, 12, 0, 0));
        const ymd = cellDate.toISOString().slice(0, 10);
        const inMonth = cellDate.getUTCMonth() === today.month - 1;
        const isToday = ymd === today.dateStr;
        const isSunday = cellDate.getUTCDay() === 0;
        const holiday = holidayMap.get(ymd);
        const dayEvents = eventsOnDay(ymd).slice(0, isSmall ? 1 : 3);

        cells.push(`
          <div class="m-cell ${inMonth ? "" : "muted"} ${isToday ? "today" : ""}">
            <div class="m-day-row">
              <span class="m-num ${isSunday || holiday ? "red" : ""}">${cellDate.getUTCDate()}</span>
              ${holiday ? `<span class="m-hol">${escapeHtml(truncateText(holiday, 14))}</span>` : ""}
            </div>
            <div class="m-ev-list">
              ${dayEvents
                .map((ev) => {
                  const col = CALENDAR_HEX[ev.color];
                  return `<div class="m-ev" style="background:${col.bg};color:${col.fg};">
                    ${ev.isAllDay ? "" : `${ev.startTimeLabel} `}${escapeHtml(truncateText(ev.summary, 18))}
                  </div>`;
                })
                .join("")}
            </div>
          </div>
        `);
      }

      const monthWeekdays = isEn
        ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        : ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

      bodyHtml = `
        <div class="month-grid" style="grid-template-rows: auto repeat(${numRows}, 1fr);">
          ${monthWeekdays
            .map(
              (wd, idx) =>
                `<div class="m-head ${idx === 6 ? "red" : ""}">${wd}</div>`
            )
            .join("")}
          ${cells.join("")}
        </div>
      `;
    } else if (ctx.config.viewMode === "week") {
      const todayUtc = new Date(`${today.dateStr}T12:00:00Z`);
      const dow = (todayUtc.getUTCDay() + 6) % 7; // Mon=0
      const weekMonday = addDaysUtcStr(today.dateStr, -dow);
      const weekDays = Array.from({ length: 7 }, (_, i) => addDaysUtcStr(weekMonday, i));

      bodyHtml = `
        <div class="week-grid">
          ${weekDays
            .map((ymd) => {
              const info = formatDayHeading(ymd, lang);
              const isToday = ymd === today.dateStr;
              const holiday = holidayMap.get(ymd);
              const dayEvents = eventsOnDay(ymd).slice(0, 7);
              return `
                <div class="w-col ${isToday ? "today" : ""}">
                  <div class="w-head">
                    <span class="w-wd">${info.weekday}</span>
                    <span class="w-num ${holiday ? "red" : ""}">${
                      isEn ? `${info.monthShort} ${info.dayNum}` : `${info.dayNum}.${info.monthShort}`
                    }</span>
                  </div>
                  ${holiday ? `<div class="hol-tag">${escapeHtml(holiday)}</div>` : ""}
                  <div class="w-events">
                    ${
                      dayEvents.length === 0
                        ? `<div class="empty-day">${isEn ? "No events" : "Keine Termine"}</div>`
                        : dayEvents
                            .map((ev) => {
                              const col = CALENDAR_HEX[ev.color];
                              return `<div class="ev-card" style="border-left: 6px solid ${col.bg};">
                                <div class="ev-time">${escapeHtml(ev.startTimeLabel)}</div>
                                <div class="ev-title">${escapeHtml(truncateText(ev.summary, 42))}</div>
                              </div>`;
                            })
                            .join("")
                    }
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      `;
    } else {
      // Agenda View (default)
      const horizon = isSmall ? 5 : ctx.config.daysAhead;
      const daysWithItems: Array<{
        ymd: string;
        holiday?: string;
        items: CalendarEventItem[];
      }> = [];

      for (let i = 0; i < horizon; i++) {
        const ymd = addDaysUtcStr(today.dateStr, i);
        const items = eventsOnDay(ymd);
        const holiday = holidayMap.get(ymd);
        if (i === 0 || items.length > 0 || holiday) {
          daysWithItems.push({ ymd, holiday, items });
        }
      }

      const todayBlock = daysWithItems[0]!;
      const upcoming = daysWithItems.slice(1, isSmall ? 4 : isLandscape ? 8 : 7);

      const renderEventRows = (list: CalendarEventItem[], max = 6) =>
        list
          .slice(0, max)
          .map((ev) => {
            const col = CALENDAR_HEX[ev.color];
            return `<div class="ag-row">
              <span class="ag-dot" style="background:${col.bg};"></span>
              <span class="ag-time">${escapeHtml(ev.startTimeLabel)}</span>
              <span class="ag-sum">${escapeHtml(truncateText(ev.summary, 58))}${
              ev.location
                ? ` <em class="ag-loc">(${escapeHtml(truncateText(ev.location, 24))})</em>`
                : ""
            }</span>
            </div>`;
          })
          .join("");

      const todayHeadingDate = isEn
        ? `${weekdayLong}, ${monthYearStr} ${today.day}`
        : `${weekdayLong}, ${today.day}. ${monthYearStr}`;

      bodyHtml = `
        <div class="agenda-layout">
          <section class="today-card">
            <div class="today-top">
              <span class="today-badge">${isEn ? "TODAY" : "HEUTE"}</span>
              <span class="today-sub">${escapeHtml(todayHeadingDate)}</span>
            </div>
            ${
              todayBlock.holiday
                ? `<div class="hol-banner">${isEn ? "Public Holiday" : "Feiertag"}: ${escapeHtml(todayBlock.holiday)}</div>`
                : ""
            }
            <div class="today-list">
              ${
                todayBlock.items.length > 0
                  ? renderEventRows(todayBlock.items, 5)
                  : activeSources.length === 0
                    ? isEn
                      ? `<div class="setup-hint">No iCal URLs configured yet — add up to 4 ICS calendars under <strong>Modules &amp; Studio</strong> in OpenPaper Hub.</div>`
                      : `<div class="setup-hint">Noch keine iCal-URL hinterlegt — trage in der OpenPaper Hub Web-GUI unter <strong>Module</strong> bis zu 4 ICS-Kalender ein. Feiertage werden bereits automatisch angezeigt.</div>`
                    : `<div class="empty-today">${isEn ? "No scheduled events today." : "Heute stehen keine Termine an."}</div>`
              }
            </div>
          </section>

          <section class="upcoming-grid">
            ${
              upcoming.length === 0
                ? `<div class="empty-upcoming">${
                    isEn
                      ? `No upcoming events or holidays in the next ${horizon} days.`
                      : `Keine weiteren Termine oder Feiertage in den nächsten ${horizon} Tagen.`
                  }</div>`
                : upcoming
                    .map((day) => {
                      const info = formatDayHeading(day.ymd, lang);
                      return `<div class="up-day">
                        <div class="up-date">
                          <span class="up-wd">${escapeHtml(info.weekday)}</span>
                          <span class="up-num ${day.holiday ? "red" : ""}">${info.dayNum}</span>
                          <span class="up-mo">${escapeHtml(info.monthShort)}</span>
                        </div>
                        <div class="up-items">
                          ${
                            day.holiday
                              ? `<div class="hol-line">${escapeHtml(day.holiday)}</div>`
                              : ""
                          }
                          ${renderEventRows(day.items, 4)}
                        </div>
                      </div>`;
                    })
                    .join("")
            }
          </section>
        </div>
      `;
    }

    const html = `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${ctx.logicalWidth}px;
    height: ${ctx.logicalHeight}px;
    background: #FFFFFF;
    color: #000000;
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    overflow: hidden;
  }
  .page {
    width: 100%;
    height: 100%;
    padding: ${pad}px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: ${isSmall ? 10 : 20}px;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    border-bottom: ${isSmall ? 3 : 5}px solid #000000;
    padding-bottom: ${isSmall ? 8 : 16}px;
  }
  .header-left {
    display: flex;
    align-items: baseline;
    gap: ${isSmall ? 12 : 24}px;
  }
  .big-day {
    font-size: ${isSmall ? 46 : 92}px;
    font-weight: 900;
    line-height: 0.85;
    color: #FF0000;
  }
  .h-title {
    font-size: ${isSmall ? 24 : 42}px;
    font-weight: 900;
    line-height: 1;
  }
  .h-sub {
    font-size: ${isSmall ? 13 : 21}px;
    font-weight: 700;
    margin-top: 4px;
  }
  .kw-pill {
    border: 3px solid #000000;
    padding: ${isSmall ? "4px 10px" : "8px 18px"};
    font-size: ${isSmall ? 13 : 22}px;
    font-weight: 900;
  }
  .main { flex: 1; min-height: 0; display: flex; flex-direction: column; }

  /* Agenda */
  .agenda-layout {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: ${isSmall ? 10 : 22}px;
    overflow: hidden;
  }
  .today-card {
    border: ${isSmall ? 3 : 4}px solid #000000;
    padding: ${isSmall ? 12 : 24}px;
    background: #FFFFFF;
  }
  .today-top {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 12px;
  }
  .today-badge {
    background: #FF0000;
    color: #FFFFFF;
    font-size: ${isSmall ? 12 : 17}px;
    font-weight: 900;
    letter-spacing: 0.12em;
    padding: 4px 12px;
  }
  .today-sub { font-size: ${isSmall ? 15 : 24}px; font-weight: 800; }
  .hol-banner {
    background: #FFFF00;
    color: #000000;
    border: 2px solid #000000;
    padding: 6px 12px;
    font-size: 18px;
    font-weight: 800;
    margin-bottom: 10px;
  }
  .today-list { display: flex; flex-direction: column; gap: 10px; }
  .ag-row {
    display: flex;
    align-items: baseline;
    gap: 12px;
    font-size: ${isSmall ? 14 : 23}px;
    line-height: 1.3;
  }
  .ag-dot {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
    border: 2px solid #000000;
    display: inline-block;
  }
  .ag-time {
    width: ${isSmall ? 72 : 112}px;
    flex-shrink: 0;
    font-weight: 900;
  }
  .ag-sum { font-weight: 700; }
  .ag-loc { font-style: normal; font-weight: 500; }
  .setup-hint, .empty-today, .empty-upcoming {
    font-size: ${isSmall ? 13 : 20}px;
    line-height: 1.45;
  }
  .upcoming-grid {
    flex: 1;
    display: grid;
    grid-template-columns: ${isLandscape && !isSmall ? "1fr 1fr" : "1fr"};
    gap: ${isSmall ? 8 : 16}px 28px;
    align-content: start;
    overflow: hidden;
  }
  .up-day {
    border-top: 2px solid #000000;
    padding-top: ${isSmall ? 6 : 14}px;
    display: flex;
    gap: 18px;
    align-items: flex-start;
  }
  .up-date {
    width: ${isSmall ? 54 : 84}px;
    flex-shrink: 0;
    text-align: center;
    border: 2px solid #000000;
    padding: 6px 4px;
  }
  .up-wd { display: block; font-size: 13px; font-weight: 900; text-transform: uppercase; }
  .up-num { display: block; font-size: ${isSmall ? 22 : 34}px; font-weight: 900; line-height: 1; margin: 2px 0; }
  .up-num.red { color: #FF0000; }
  .up-mo { display: block; font-size: 13px; font-weight: 700; text-transform: uppercase; }
  .up-items { flex: 1; display: flex; flex-direction: column; gap: 6px; }
  .hol-line {
    font-size: 18px;
    font-weight: 900;
    color: #FF0000;
  }

  /* Month Grid */
  .month-grid {
    flex: 1;
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    border-top: 3px solid #000000;
    border-left: 3px solid #000000;
  }
  .m-head {
    border-right: 3px solid #000000;
    border-bottom: 3px solid #000000;
    padding: 8px;
    text-align: center;
    font-size: ${isSmall ? 12 : 19}px;
    font-weight: 900;
    background: #000000;
    color: #FFFFFF;
  }
  .m-head.red { background: #FF0000; }
  .m-cell {
    border-right: 2px solid #000000;
    border-bottom: 2px solid #000000;
    padding: ${isSmall ? 4 : 8}px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    overflow: hidden;
  }
  .m-cell.muted { background: #FFFFFF; }
  .m-cell.muted .m-num { font-weight: 500; }
  .m-cell.muted .m-hol { display: none; }
  .m-cell.today { outline: 5px solid #0000FF; outline-offset: -5px; }
  .m-day-row { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; }
  .m-num { font-size: ${isSmall ? 14 : 23}px; font-weight: 900; }
  .m-num.red { color: #FF0000; }
  .m-hol { font-size: 11px; font-weight: 800; color: #FF0000; text-align: right; }
  .m-ev-list { display: flex; flex-direction: column; gap: 3px; }
  .m-ev {
    font-size: ${isSmall ? 10 : 13}px;
    font-weight: 800;
    padding: 2px 5px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Week Grid */
  .week-grid {
    flex: 1;
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 10px;
  }
  .w-col {
    border: 3px solid #000000;
    padding: 12px 10px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .w-col.today { border-width: 5px; border-color: #0000FF; }
  .w-head { border-bottom: 2px solid #000000; padding-bottom: 8px; text-align: center; }
  .w-wd { display: block; font-size: 15px; font-weight: 900; text-transform: uppercase; }
  .w-num { display: block; font-size: 24px; font-weight: 900; margin-top: 2px; }
  .w-num.red { color: #FF0000; }
  .hol-tag { background: #FF0000; color: #FFFFFF; font-size: 13px; font-weight: 800; padding: 3px 6px; text-align: center; }
  .w-events { display: flex; flex-direction: column; gap: 8px; }
  .ev-card { padding-left: 8px; }
  .ev-time { font-size: 13px; font-weight: 900; }
  .ev-title { font-size: 15px; font-weight: 700; line-height: 1.25; }
  .empty-day { font-size: 14px; font-weight: 600; font-style: italic; }

  .footer {
    border-top: 3px solid #000000;
    padding-top: 8px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: ${isSmall ? 11 : 15}px;
    font-weight: 700;
  }
  .legend { display: flex; flex-wrap: wrap; gap: 14px; }
  .leg-item { display: inline-flex; align-items: center; gap: 6px; }
  .leg-dot { width: 12px; height: 12px; border: 2px solid #000000; display: inline-block; }
</style>
</head>
<body>
  <div class="page">
    <header class="header">
      <div class="header-left">
        <div class="big-day">${today.day}</div>
        <div>
          <div class="h-title">${escapeHtml(effectiveTitle)}</div>
          <div class="h-sub">${escapeHtml(weekdayLong)} · ${escapeHtml(monthYearStr)}</div>
        </div>
      </div>
      <div class="kw-pill">${weekPill}</div>
    </header>

    <main class="main">${bodyHtml}</main>

    <footer class="footer">
      <div class="legend">
        ${activeSources
          .map((s) => {
            const col = CALENDAR_HEX[s.color];
            return `<span class="leg-item"><i class="leg-dot" style="background:${col.bg};"></i>${escapeHtml(s.name)}</span>`;
          })
          .join("")}
        ${
          ctx.config.showGermanHolidays
            ? `<span class="leg-item"><i class="leg-dot" style="background:#FF0000;"></i>${
                isEn ? "Holidays" : "Feiertage"
              } (${escapeHtml(ctx.config.bundesland)})</span>`
            : ""
        }
      </div>
      <span>OpenPaper Hub</span>
    </footer>
  </div>
</body>
</html>`;

    return {
      kind: "html",
      html,
      meta: {
        viewMode: ctx.config.viewMode,
        eventCount: events.length,
      },
    };
  },
};
