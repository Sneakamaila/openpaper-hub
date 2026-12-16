import type { AppLanguage } from "@openpaper/shared";

export type BundeslandCode =
  | "DE-ALL"
  | "BW"
  | "BY"
  | "BE"
  | "BB"
  | "HB"
  | "HH"
  | "HE"
  | "MV"
  | "NI"
  | "NW"
  | "RP"
  | "SL"
  | "SN"
  | "ST"
  | "SH"
  | "TH";

export interface GermanHoliday {
  dateStr: string; // YYYY-MM-DD
  name: string;
}

/**
 * Computes Easter Sunday (UTC noon) for any Gregorian year using the anonymous Meeus/Jones/Butcher algorithm.
 */
export function computeEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=March, 4=April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
}

function addDaysStr(base: Date, deltaDays: number): string {
  const d = new Date(base.getTime() + deltaDays * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function fmtDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const HOLIDAY_EN: Record<string, string> = {
  Neujahr: "New Year's Day",
  Karfreitag: "Good Friday",
  Ostermontag: "Easter Monday",
  "Tag der Arbeit": "Labour Day",
  "Christi Himmelfahrt": "Ascension Day",
  Pfingstmontag: "Whit Monday",
  "Tag der Deutschen Einheit": "German Unity Day",
  "1. Weihnachtstag": "Christmas Day",
  "2. Weihnachtstag": "Boxing Day",
  "Heilige Drei Könige": "Epiphany",
  "Internationaler Frauentag": "International Women's Day",
  Fronleichnam: "Corpus Christi",
  "Mariä Himmelfahrt": "Assumption Day",
  Weltkindertag: "World Children's Day",
  Reformationstag: "Reformation Day",
  Allerheiligen: "All Saints' Day",
  "Buß- und Bettag": "Repentance & Prayer Day",
};

export function getGermanHolidaysForYear(
  year: number,
  bundesland: BundeslandCode = "DE-ALL",
  lang: AppLanguage = "de"
): GermanHoliday[] {
  const easter = computeEasterSunday(year);
  const holidays: GermanHoliday[] = [
    { dateStr: fmtDate(year, 1, 1), name: "Neujahr" },
    { dateStr: addDaysStr(easter, -2), name: "Karfreitag" },
    { dateStr: addDaysStr(easter, 1), name: "Ostermontag" },
    { dateStr: fmtDate(year, 5, 1), name: "Tag der Arbeit" },
    { dateStr: addDaysStr(easter, 39), name: "Christi Himmelfahrt" },
    { dateStr: addDaysStr(easter, 50), name: "Pfingstmontag" },
    { dateStr: fmtDate(year, 10, 3), name: "Tag der Deutschen Einheit" },
    { dateStr: fmtDate(year, 12, 25), name: "1. Weihnachtstag" },
    { dateStr: fmtDate(year, 12, 26), name: "2. Weihnachtstag" },
  ];

  if (bundesland === "BW" || bundesland === "BY" || bundesland === "ST") {
    holidays.push({ dateStr: fmtDate(year, 1, 6), name: "Heilige Drei Könige" });
  }
  if (bundesland === "BE" || bundesland === "MV") {
    holidays.push({ dateStr: fmtDate(year, 3, 8), name: "Internationaler Frauentag" });
  }
  if (
    bundesland === "BW" ||
    bundesland === "BY" ||
    bundesland === "HE" ||
    bundesland === "NW" ||
    bundesland === "RP" ||
    bundesland === "SL"
  ) {
    holidays.push({ dateStr: addDaysStr(easter, 60), name: "Fronleichnam" });
  }
  if (bundesland === "BY" || bundesland === "SL") {
    holidays.push({ dateStr: fmtDate(year, 8, 15), name: "Mariä Himmelfahrt" });
  }
  if (bundesland === "TH") {
    holidays.push({ dateStr: fmtDate(year, 9, 20), name: "Weltkindertag" });
  }
  if (
    bundesland === "BB" ||
    bundesland === "HB" ||
    bundesland === "HH" ||
    bundesland === "MV" ||
    bundesland === "NI" ||
    bundesland === "SN" ||
    bundesland === "ST" ||
    bundesland === "SH" ||
    bundesland === "TH"
  ) {
    holidays.push({ dateStr: fmtDate(year, 10, 31), name: "Reformationstag" });
  }
  if (
    bundesland === "BW" ||
    bundesland === "BY" ||
    bundesland === "NW" ||
    bundesland === "RP" ||
    bundesland === "SL"
  ) {
    holidays.push({ dateStr: fmtDate(year, 11, 1), name: "Allerheiligen" });
  }
  if (bundesland === "SN") {
    // Wednesday before Nov 23
    const nov23 = new Date(Date.UTC(year, 10, 23, 12, 0, 0));
    const dow = nov23.getUTCDay(); // 0=Sun..6=Sat
    const daysBack = ((dow + 7 - 3) % 7) || 7;
    holidays.push({ dateStr: addDaysStr(nov23, -daysBack), name: "Buß- und Bettag" });
  }

  return holidays
    .map((h) => ({
      dateStr: h.dateStr,
      name: lang === "en" ? HOLIDAY_EN[h.name] ?? h.name : h.name,
    }))
    .sort((a, b) => a.dateStr.localeCompare(b.dateStr));
}
