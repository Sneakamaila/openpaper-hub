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
    version: "v0.2.5",
    date: "2026-12-16",
    title: {
      de: "Natürliche Sprache, aufgeräumte Oberfläche & Smartphone-Optimierung",
      en: "Human-Friendly Copy, UI Consistency & Mobile UX Overhaul",
    },
    summary: {
      de: "Überarbeitet alle Beschriftungen von technischem Fachjargon zu klarer Alltagssprache (DE & EN), behebt gemischte 12h/24h-Zeitfelder und optimiert jede Ansicht konsequent fürs Smartphone.",
      en: "Replaces developer jargon with clear everyday language across DE & EN, unifies 24-hour time inputs, aligns single- and multi-frame cards, and eliminates mobile horizontal overflows.",
    },
    highlights: [
      {
        tag: "improved",
        de: "Verständliche Alltagssprache in allen Menüs: Einheitliche Begriffe (‚Rahmen‘, ‚Anzeigen‘, ‚Vorlagen‘), übersetzte Auslöser/Kategorien und schnelle Intervall-Auswahl ohne Sekundenrechnerei.",
        en: "Clear everyday terminology across every screen ('Frames', 'Screens', 'Templates'), translated wakeup reasons and log categories, plus one-click interval presets.",
      },
      {
        tag: "fix",
        de: "Smartphone-Feinschliff ohne horizontales Scrollen: Kompakter Header, vollständig lesbare Einrichtungs-URLs, mobile Karten für Zeitpläne, Systemlog & Batterieverlauf.",
        en: "Zero-overflow mobile layout: compact header, readable endpoint URLs, and responsive card layouts for Schedules, System Logs, and Battery Telemetry.",
      },
      {
        tag: "improved",
        de: "Aufgeräumtes Studio & Systemlog: Vorlagenwahl über ‚+ Neue Anzeige‘, einklappbare Profi-Farbregler, einheitliche 24-Stunden-Zeiteingaben und aufklappbare Log-Details.",
        en: "Cleaner Studio & Logs: template picker modal for '+ New Screen', collapsible advanced image tuning, consistent 24h time inputs, and expandable log details.",
      },
    ],
  },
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
];
