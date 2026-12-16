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
    version: "v0.2.4",
    date: "2026-12-16",
    title: {
      de: "Realistische Spectra-6 Display-Vorschau, echtes Passepartout & Lesbarkeits-Feinschliff",
      en: "Hardware-Calibrated Spectra-6 Preview, Authentic Mat & High-Contrast Polish",
    },
    summary: {
      de: "Kalibriert die Dashboard-Vorschau anhand echter OpenPaper-L Fotos auf die reale Panel-Farbe (kühles Schiefergrau #A0AAB3 im reinweißen Passepartout) und verbessert Kontrast sowie Fotohelligkeit.",
      en: "Calibrates the dashboard preview from real OpenPaper L photographs to authentic cool slate-gray reflectance (#A0AAB3) inside a crisp white mat, while fixing dark-green badge contrast and boosting photo luminance.",
    },
    highlights: [
      {
        tag: "improved",
        de: "Hardware-getreue Dashboard-Simulation: Kühler Spectra-6 Grundton (#A0AAB3) statt Warmbeige, echte OpenPaper L & 7 Passepartout-Proportionen (#F2F3F4) und realistische Tiefenkante.",
        en: "True-to-hardware Spectra-6 dashboard simulation with cool slate reflectance (#A0AAB3), measured OpenPaper L & 7 museum mat proportions (#F2F3F4), and realistic beveled depth.",
      },
      {
        tag: "fix",
        de: "Kontrastreicher weißer Text auf dunklen Spectra-6 Grünflächen bei Tier des Tages (IUCN ‚Nicht gefährdet‘), Kalender-Feeds und Testbild.",
        en: "High-contrast white text on dark Spectra-6 green pigments across Animal of the Day ('Least Concern' badge), green Calendar tags, and Calibration Card.",
      },
      {
        tag: "improved",
        de: "Sanfte Helligkeits- und Farbanhebung für eingebettete Fotos (‚Editorial Hybrid‘ & ‚Photo Calibrated‘) gegen das typisch dunklere E-Ink-Licht sowie ausgewogeneres Tierporträt-Layout.",
        en: "Gentle exposure and saturation lift on embedded photos ('Editorial Hybrid' & 'Photo Calibrated') for reflective E-Ink displays, plus tighter Animal card proportions and bolder blue subtitles.",
      },
    ],
  },
  {
    version: "v0.2.3",
    date: "2026-12-16",
    title: {
      de: "Gestochen scharfe E-Ink Schrift, aufgeräumtes Dashboard & Layout-Feinschliff",
      en: "Razor-Sharp E-Ink Typography, Cleaner Dashboard & Layout Polish",
    },
    summary: {
      de: "Beseitigt ausgefranste und grünstichige Schriften auf dem echten Spectra-6 Display, entfernt Entwickler-Ballast aus dem Dashboard und glättet Rahmen-Plaketten sowie die Changelog-Ausrichtung.",
      en: "Eliminates broken and green-fringed E-Ink typography on real Spectra-6 hardware, removes unneeded simulator chrome from the dashboard, and refines frame plaques and changelog alignment.",
    },
    highlights: [
      {
        tag: "fix",
        de: "Gestochen scharfer E-Ink Textdruck: Deaktiviertes Chromium-Subpixel-Rendering (kein RGB-Grünstich) plus UI-Kantenschutz im ‚Editorial Hybrid‘-Modus für durchgängig satt-schwarze Buchstaben bei weiterhin fein geditherten Fotos.",
        en: "Razor-sharp E-Ink typography: disabled Chromium LCD subpixel RGB fringes and added crisp UI/text edge protection in 'Editorial Hybrid' so text strokes stay jet black while embedded photos retain smooth Atkinson dithering.",
      },
      {
        tag: "improved",
        de: "Lesbarkeits-Upgrade über alle 6 HTML-Module: Kräftige Systemschriften (Noto Sans / Noto Serif / DejaVu Sans), größere Fließtexte ohne Blocksatz-Lücken und voller Vollton-Kontrast ohne graue E-Ink-Raster.",
        en: "Typography upgrade across all 6 HTML modules using balanced Noto Sans / Noto Serif / DejaVu Sans typefaces, larger body copy without ragged justified gaps, and solid high-contrast text without halftone stippling.",
      },
      {
        tag: "improved",
        de: "Aufgeräumtes Dashboard (Entwickler-Button ‚Abruf simulieren‘ entfernt), harmonische zweizeilige paperlesspaper Rahmen-Plakette ohne hängende Trennpunkte und bündig ausgerichtetes Changelog.",
        en: "Cleaner dashboard (removed developer 'Simulate Wakeup' button), balanced 2-line paperlesspaper gallery plaque without dangling middots, and aligned multi-tier changelog layout.",
      },
    ],
  },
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
];
