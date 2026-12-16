export interface ChangelogHighlight {
  tag: "new" | "improved" | "fix";
  de: string;
  en: string;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  title: { de: string; en: string };
  summary: { de: string; en: string };
  highlights: ChangelogHighlight[];
}

/** Last 3 user-facing releases displayed in System & Setup. */
export const RECENT_CHANGELOG: ReadonlyArray<ChangelogEntry> = [
  {
    version: "v0.2.2",
    date: "2026-12-16",
    title: {
      de: "Modul-Rotation (Playlisten), Regel-Bearbeitung & Nächstes-Motiv-Steuerung",
      en: "Module Rotation Playlists, Rule Editing & Next-Module Controls",
    },
    summary: {
      de: "Mehrere Module automatisch bei jedem Aufwachen (z. B. stündlich) der Reihe nach oder zufällig rotieren lassen – inklusive Vorab-Rendering vor dem Wakeup und Live-Vorschau im Zeitstrahl.",
      en: "Automatically rotate across multiple modules on each wakeup (e.g. hourly) in sequence or shuffle—with predictive pre-rendering before wakeup and multi-color timeline previews.",
    },
    highlights: [
      {
        tag: "new",
        de: "Rotation (Playlist) in Zeitplänen: Beliebig viele Module (bis zu 32 Einträge) in einer Regel kombinieren – ‚Der Reihe nach‘ oder ‚Zufällig ohne Direkt-Wiederholung‘.",
        en: "Playlist rotations in Schedules: combine multiple modules (up to 32 steps) inside a single rule—sequentially or shuffled without consecutive repeats.",
      },
      {
        tag: "new",
        de: "Zeitplan-Regeln lassen sich jetzt direkt bearbeiten und bestehende Module mit 2 Klicks als stündliche Rotation anlegen.",
        en: "Schedule rules can now be edited directly, plus a 2-click helper creates an hourly rotation across all active modules.",
      },
      {
        tag: "new",
        de: "Direkte Steuerung ‚Nächstes Motiv‘ auf Dashboard, Gerätedetails & Zeitplan-Karten sowie mehrfarbiger 24h-Rotations-Zeitstrahl.",
        en: "Direct 'Next Module' skip controls across Dashboard, Device Detail, and Schedule cards, paired with a multi-color 24-hour rotation timeline.",
      },
      {
        tag: "improved",
        de: "Prädiktiver Worker rendert das nächste Rotations-Motiv schon 3 Minuten vor dem Aufwachen vor – Auslieferung weiterhin in unter 50 ms bei maximaler Akkuschonung.",
        en: "Predictive worker pre-renders the upcoming rotation screen ahead of scheduled wakeups so ESP32 delivery stays under 50 ms with full battery savings.",
      },
    ],
  },
  {
    version: "v0.2.1",
    date: "2026-12-16",
    title: {
      de: "Realistische paperlesspaper Rahmen, Zweisprachigkeit & Systemlog",
      en: "Realistic paperlesspaper Frames, Bilingual UI & System Log",
    },
    summary: {
      de: "Realitätsgetreue OpenPaper L & 7 Rahmenvorschau mit allen Original-Holz- und Farbvarianten, wählbare System- und Modulsprache (DE/EN), Changelog und 7-Tage-Systemprotokoll.",
      en: "True-to-life OpenPaper L & 7 frame previews with all official wood and color finishes, DE/EN language switcher for dashboard and modules, in-app changelog, and 7-day rolling system log.",
    },
    highlights: [
      {
        tag: "new",
        de: "Authentische OpenPaper L (8 Farben inkl. Eiche, Wenge, Mintgrün, Leuchthellrot) und OpenPaper 7 (3 Farben inkl. breiterem Passepartout & UV70-Glasglanz).",
        en: "Authentic OpenPaper L (8 finishes incl. Solid Oak, Wenge, Mint Green, Bright Red) and OpenPaper 7 (3 finishes with accurate wider mat & UV70 glass sheen).",
      },
      {
        tag: "new",
        de: "Zweisprachiges Dashboard (Deutsch / Englisch) inklusive automatischer Umstellung aller 7 Inhaltsmodule und Plugin-Masken.",
        en: "Bilingual dashboard (German / English) that also switches all 7 content modules and plugin forms.",
      },
      {
        tag: "new",
        de: "Fortlaufendes 7-Tage-Systemlog unter System & Setup zur sofortigen Erkennung von Wakeup-, Render- oder Netzwerk-Unregelmäßigkeiten.",
        en: "Rolling 7-day system log in System & Setup to spot wakeup, render, sync, or network irregularities at a glance.",
      },
      {
        tag: "new",
        de: "Übersichtliches Changelog der letzten 3 Updates direkt in der Web-Oberfläche.",
        en: "Clear release changelog covering the latest 3 updates directly inside the web UI.",
      },
    ],
  },
  {
    version: "v0.2.0",
    date: "2026-12-16",
    title: {
      de: "5 neue Alltags- & Redaktionsmodule + Editorial-Hybrid Dithering",
      en: "5 Everyday & Editorial Modules + Editorial-Hybrid Dithering",
    },
    summary: {
      de: "Wetter, Zeitungs-Titelseite, Kalender, Wikipedia Artikel des Tages und Tier des Tages sowie farbreiner Text-/Foto-Hybridmodus.",
      en: "Weather, Broadsheet Newspaper, Calendar, Wikipedia Featured Article, Animal of the Day, plus pure-color-safe Editorial-Hybrid dithering.",
    },
    highlights: [
      {
        tag: "new",
        de: "5 neue Module: Wetter (Open-Meteo/DWD), Zeitung (RSS/Atom Titelseite), iCal/ICS Kalender mit Feiertagen, Wikipedia Artikel des Tages & Tier des Tages (60 Arten).",
        en: "5 new modules: Weather (Open-Meteo), Front-Page Newspaper (RSS/Atom), iCal/ICS Calendar with public holidays, Wikipedia Featured Article & Animal of the Day (60 species).",
      },
      {
        tag: "improved",
        de: "Neuer Spectra-6 Modus ‚Editorial Hybrid‘ schützt reine Vollfarben (Schwarz, Weiß, Rot, Gelb, Blau, Grün) vor Dither-Rauschen und dithert nur eingebettete Fotos.",
        en: "New Spectra-6 'Editorial Hybrid' preset snaps pure ink colors cleanly while applying Atkinson dithering only to photographs.",
      },
      {
        tag: "fix",
        de: "Zeitzonenunabhängige Verarbeitung ganztägiger iCal-Kalendereinträge (VALUE=DATE) und erhöhte CI-Timeouts.",
        en: "Host-timezone-independent parsing of all-day iCal VALUE=DATE events and hardened CI integration test timeouts.",
      },
    ],
  },
];
