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
    version: "v0.4.9",
    date: "2026-12-17",
    title: {
      de: "Automatische Wiederherstellung nach Rahmen-Downloadfehlern & Batteriewechseln",
      en: "Automatic Recovery After Frame Download Errors & Battery Swaps",
    },
    summary: {
      de: "Der Bild-Gateway-Endpunkt /d/:slug/i.bmp sendet ab sofort immer einen gültigen Last-Modified-Header zusammen mit dem ETag, um einen Cache-Deadlock in der OpenPaper Offline-Firmware (v0.1.41) dauerhaft zu beheben.",
      en: "The image gateway endpoint /d/:slug/i.bmp now always sends a valid Last-Modified header alongside ETag to eliminate a cache-skip deadlock in the OpenPaper offline firmware (v0.1.41).",
    },
    highlights: [
      {
        tag: "fix",
        de: "Behebung des „Picture download failed“-Stillstands: Nach einem früheren Ladefehler oder Batteriewechsel löscht die Firmware ihr EEPROM-ETag-Feld. Ohne Last-Modified-Header wertete die Firmware den Vergleich als ‚unverändert‘ und lud das Bild nicht mehr herunter — jetzt erholt sich der Rahmen automatisch beim nächsten Aufwachen.",
        en: "Fixes permanent 'Picture download failed' lockups: after any prior error or battery swap, firmware v0.1.41 clears its EEPROM validator and mistakenly treated an omitted Last-Modified header as a match. Emitting Last-Modified unblocks affected frames on the next wakeup.",
      },
      {
        tag: "improved",
        de: "Vollständige 304-Cache- & Telemetrie-Kompatibilität: Unveränderte Aufrufe beantworten Anfragen weiterhin sparsam per If-None-Match (HTTP 304) inklusive konsistenter Header auch in der Abruf-Simulation.",
        en: "Full 304 cache & telemetry parity: unchanged wakeups still short-circuit via If-None-Match (HTTP 304) with consistent headers across live gateway responses and wakeup simulations.",
      },
    ],
  },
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
];
