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
    version: "v0.4.8",
    date: "2026-12-17",
    title: {
      de: "Sofortiges Standby-Bild auf echten OpenPaper Rahmen (ohne Fehlermeldung)",
      en: "Instant Native Standby Image on Real OpenPaper Frames (Zero Firmware Errors)",
    },
    summary: {
      de: "Wenn keine Anzeige aktiv ist (keine Module angelegt, Modul deaktiviert oder kein Zeitplan aktiv), rendert OpenPaper Hub sofort das Standby-Bild in den Cache und liefert es blitzschnell ohne Chromium an den echten Rahmen aus.",
      en: "Whenever no screen is active (no modules configured, module disabled, or no active schedule rule), OpenPaper Hub renders the standby screen directly into cache and serves it instantaneously without Chromium.",
    },
    highlights: [
      {
        tag: "fix",
        de: "Standby-Bild direkt auf dem echten Rahmen: Statt Fehlermeldungen oder Kaltstart-Timeouts bei fehlenden Anzeigen oder pausierten Zeitplänen erhält der OpenPaper-Rahmen jetzt zuverlässig ein abgestimmtes 4-Bit Spectra-6 Standby-Bild.",
        en: "Native Standby image on physical frames: replaces error screens and cold-start timeouts with a calibrated 4-bit Spectra-6 Standby image whenever no screen or schedule is active.",
      },
      {
        tag: "improved",
        de: "Vollständiger Ausfall- & Vorschau-Abgleich: Das Dashboard zeigt jetzt exakt dasselbe gerenderte Standby-Bild (E-Ink / Original & BMP-Download) an, das auch auf den Rahmen geladen wird, inklusive Notfall-Fallback bei Render-Fehlern.",
        en: "Unified preview and resilient fallback: Dashboard renders the exact Standby bitmap served to hardware (E-Ink, Original & BMP download) and falls back cleanly if a live plugin render fails.",
      },
    ],
  },
  {
    version: "v0.4.7",
    date: "2026-12-17",
    title: {
      de: "Konstante Rahmengröße & exakte Display-Proportionen bei allen Rahmenfarben",
      en: "Locked Frame Geometry & Exact Display Aspect Ratio Across All Frame Finishes",
    },
    summary: {
      de: "Verhindert das Schrumpfen der Rahmenvorschau beim Wechsel zu kürzeren Farbnamen (z. B. Weiß, Grau, Wenge oder Echtholz) und setzt das E-Paper-Passepartout auf das exakte Panel-Seitenverhältnis.",
      en: "Prevents frame preview resizing when switching between frame finishes with shorter color labels and locks the passepartout cutout to the exact physical E-Ink panel aspect ratio.",
    },
    highlights: [
      {
        tag: "fix",
        de: "Stabile Rahmenbreite bei allen 8 OpenPaper-L- & 3 OpenPaper-7-Farben: Die Vorschau richtet sich nicht mehr nach der Textlänge der Info-Plakette darunter, sondern behält exakt ihre festen Außenmaße.",
        en: "Consistent outer frame dimensions across all 8 OpenPaper L and 3 OpenPaper 7 finishes — switching colors never resizes the frame to fit the label width below.",
      },
      {
        tag: "fix",
        de: "Exaktes E-Ink Seitenverhältnis im Passepartout: Der Ausschnitt bildet 1200×1600 (3:4), 1600×1200 (4:3), 480×800 (3:5) und 800×480 (5:3) geometrisch exakt statt über breitenabhängiges Prozent-Padding ab.",
        en: "Mathematically exact screen cutout ratio inside the mat: renders true 3:4 / 4:3 (OpenPaper L) and 3:5 / 5:3 (OpenPaper 7) panel geometry instead of percentage-padding distortion.",
      },
    ],
  },
  {
    version: "v0.4.6",
    date: "2026-12-17",
    title: {
      de: "Sauberer Leer-Zustand im Rahmen & Standby-Schutz für Firmware-Abrufe",
      en: "Clean Frame Empty-State Placeholder & Firmware Standby Fallback BMP",
    },
    summary: {
      de: "Verhindert defekte Bildsymbole auf Dashboard und Detailseite, wenn noch keine oder keine aktiven Anzeigen mehr existieren, und liefert echten Rahmen in diesem Zustand automatisch eine saubere Standby-Grafik aus.",
      en: "Replaces broken-image icons in the Web UI with a matte E-Ink standby screen when no screens are configured and serves a valid 4-bit Spectra-6 standby BMP on firmware wakeups.",
    },
    highlights: [
      {
        tag: "fix",
        de: "Matte E-Ink Standby-Ansicht im Rahmen: Statt eines kaputten Bild-Platzhalters zeigt die Rahmenvorschau jetzt eine saubere Standby-Tafel mit direktem ‚Anzeige anlegen‘-Button (ohne 404-Fehler).",
        en: "Authentic E-Ink standby screen inside FrameMockup: replaces broken image icons and 404 errors with a matte standby panel and a direct 'Create Screen' CTA.",
      },
      {
        tag: "improved",
        de: "Firmware-Standby-Schutz: Wenn ein OpenPaper-Rahmen bei 0 angelegten Anzeigen aufwacht, liefert /d/:slug/i.bmp eine gecachte Spectra-6 Standby-Karte (inkl. 304 ETag) statt HTTP 500.",
        en: "Graceful firmware standby BMP: when a real frame wakes up with 0 configured screens, /d/:slug/i.bmp serves a cached Spectra-6 standby card with ETag/304 support instead of throwing HTTP 500.",
      },
      {
        tag: "fix",
        de: "Sauberes Aufräumen beim Modul-Löschen & automatisches Vorab-Rendering beim Anlegen der ersten neuen Anzeige.",
        en: "Cleans up pinned/cached device references on module deletion and triggers background pre-rendering as soon as the first new screen is created.",
      },
    ],
  },
];
