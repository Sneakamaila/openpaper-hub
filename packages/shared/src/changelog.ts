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
  {
    version: "v0.4.5",
    date: "2026-12-17",
    title: {
      de: "Vollflächige Modale (Klick & Esc) sowie unsichtbare Scrollbar-Stabilisierung",
      en: "Edge-to-Edge Portal Modals (Backdrop & Esc Close) and Zero-Gutter Scrollbar Stabilization",
    },
    summary: {
      de: "Behebt den oberen Rand und den rechten Scrollbar-Streifen bei geöffneten Popups, ergänzt das Schließen per Klick auf die dunkle Fläche oder Escape und ersetzt die reservierte rechte Scrollbar-Rinne durch eine unsichtbare Zentrier-Kompensation.",
      en: "Removes the top offset and right gutter stripe on open dialogs, supports closing modals via dimmed backdrop click or Escape, and replaces permanent reserved scrollbar gutters with zero-gutter dynamic centering.",
    },
    highlights: [
      {
        tag: "fix",
        de: "Vollflächige Portal-Dialoge: Modale (‚Rahmen hinzufügen‘ & ‚Vorlage wählen‘) werden direkt auf document.body gerendert — ohne 24-px-Rand oben und ohne rechten Scrollbar-Streifen.",
        en: "Edge-to-edge portal modals: 'Add Frame' and 'Choose Screen Template' mount directly onto document.body with root scroll lock, eliminating the 24px top offset and side gutter stripe.",
      },
      {
        tag: "improved",
        de: "Natürliches Schließen: Alle Popups lassen sich jetzt zusätzlich zum X-Button jederzeit per Klick in den abgedunkelten Bereich oder per Escape-Taste schließen.",
        en: "Natural modal dismissal: every dialog can now be closed via Escape or clicking anywhere on the dimmed backdrop in addition to the X button.",
      },
      {
        tag: "improved",
        de: "Unsichtbare Scrollbar-Kompensation: Statt dauerhaft Platz am rechten Bildschirmrand zu reservieren, hält `calc(100vw - 100%)` das Layout auf kurzen und langen Seiten exakt zentriert.",
        en: "Zero-gutter scrollbar compensation: replaces reserved right-edge `scrollbar-gutter: stable` space with `calc(100vw - 100%)` compensation so short and tall tabs align pixel-perfectly without visible gutters.",
      },
    ],
  },
  {
    version: "v0.4.4",
    date: "2026-12-17",
    title: {
      de: "Kategorisierte Modul-Optionen, intelligente Sichtbarkeit & klare Menü-Untertitel",
      en: "Categorized Screen Options, Smart Field Visibility & Refreshed Page Subtitles",
    },
    summary: {
      de: "Ordnet die Einstellungen aller 10 Module in übersichtliche Themenbereiche, blendet nicht benötigte Optionen kontextabhängig aus und passt alle Menü-Untertitel an den aktuellen Funktionsumfang an.",
      en: "Organizes every module's settings into clear thematic sections, hides irrelevant options dynamically based on active mode/layout selections, and updates navigation page subtitles.",
    },
    highlights: [
      {
        tag: "improved",
        de: "Kategorisierte & sortierte Modul-Formulare (alle 10 Plugins): Klare Sektionen (z. B. Bildquelle, Darstellung, Verbindung, Feiertage), aufgeräumtes 2-Spalten-Raster und zuklappbare Experten-/Optional-Bereiche.",
        en: "Categorized & sorted forms across all 10 plugins: clean thematic sections, compact 2-column grids on desktop/tablet, and collapsible optional sections for advanced filters, manual coordinates, API keys, and extra calendars.",
      },
      {
        tag: "improved",
        de: "Kontextsensitive Optionen: Unpassende Felder (z. B. Google-Fotos-Link bei rein lokalem Ordner, Tage-Vorschau im Monatskalender oder Plaketten-Extras im Randlos-Vollbild) werden automatisch ausgeblendet.",
        en: "Context-aware field visibility: irrelevant settings (such as Google Photos sync when using local folders, agenda lookahead in month/week view, or caption extras in borderless full-bleed modes) hide automatically.",
      },
      {
        tag: "improved",
        de: "Vorlagen-Auswahl nach Kategorien sortiert & angepasste Untertitel in „Anzeigen & Studio“, „Zeitpläne & Rotation“ sowie „System & Einrichtung“.",
        en: "Template picker grouped cleanly by category alongside updated subtitles across Screens & Studio, Schedules & Rotation, and System & Setup.",
      },
    ],
  },
];
