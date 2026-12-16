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
  {
    version: "v0.1.5",
    date: "2026-12-16",
    title: {
      de: "Obsidian Gallery Studio Design & Batterie-First Zeitsteuerung",
      en: "Obsidian Gallery Studio Redesign & Battery-First Scheduler",
    },
    summary: {
      de: "Hochwertiges Studio-Interface mit eigenem Docker-Icon, Dark/Light-Switch, Einzelgerät-Hero-Bühne und überlappungsfreiem 24-Stunden-Zeitstrahl.",
      en: "Obsidian Gallery Studio interface with custom Docker emblem, dark/light theme switcher, single-device hero stage, and multi-track 24-hour wakeup timeline.",
    },
    highlights: [
      {
        tag: "improved",
        de: "Komplett überarbeitetes Dashboard mit echtem Museums-Passepartout, Split-Vergleich (E-Ink vs. Original) und Signalstärken-Anzeige.",
        en: "Redesigned Studio dashboard with museum mat preview, interactive E-Ink vs. Original split comparison slider, and Wi-Fi signal bars.",
      },
      {
        tag: "new",
        de: "Eigenes Unraid-Docker-Icon und vollständige Favicon-/Web-App-Manifest-Suite.",
        en: "Custom Unraid Docker application icon and full favicon/web-manifest suite.",
      },
      {
        tag: "new",
        de: "24-Stunden-Zeitstrahl mit Nachtruhe-Fenster, Eco-Modus-Prognose und separater Wakeup-Spur.",
        en: "Multi-track 24-hour schedule timeline with quiet-hours window, Eco-mode battery forecast, and dedicated wakeup track.",
      },
    ],
  },
];
