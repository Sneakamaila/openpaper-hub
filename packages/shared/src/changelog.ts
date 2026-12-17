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
  {
    version: "v0.4.3",
    date: "2026-12-16",
    title: {
      de: "Aufgeräumte Dashboard-Kopfzeile, Deep-Sleep-Status & ruhiges Layout",
      en: "Cleaner Header, Honest Sleep Status Badge & Zero-Shift Layout Polish",
    },
    summary: {
      de: "Entfernt irreführende Online-Punkte sowie überflüssige Untertitel, verhindert das Springen beim Erscheinen von Browser-Scrollbars und löst die Rahmen-Info-Box optisch aus dem Rahmenschatten.",
      en: "Replaces misleading online indicators with honest check-in timestamps, declutters subtitles, eliminates horizontal jumps when scrollbars appear, and separates the frame placard from the drop shadow.",
    },
    highlights: [
      {
        tag: "fix",
        de: "Realistischer Abruf-Status: Neutrales Uhr-Symbol mit ‚Letzter Abruf · vor …‘ statt grünem Online-Punkt — passend zum Batterie-Deep-Sleep.",
        en: "Honest battery check-in badge: neutral clock icon with 'Last check-in · …' instead of a misleading green online dot during Deep Sleep.",
      },
      {
        tag: "fix",
        de: "Kein Layout-Springen durch Scrollbars: Stabile Scrollbar-Rinne (`scrollbar-gutter: stable`) hält Seitenwechsel zwischen kurzen und langen Tabs exakt an Ort und Stelle.",
        en: "Zero-jump scrollbars: `scrollbar-gutter: stable` with thin subtle scrollbars keeps tab transitions completely steady.",
      },
      {
        tag: "improved",
        de: "Ausbalancierter Header & schärfere Rahmen-Plakette: Zweistufige Wortmarke ‚OpenPaper Hub‘, exakt zentrierte Desktop-Navigation, klickbare Versions-Anzeige rechts neben der Sprachwahl, entfernte Untertitel sowie größerer Abstand zum Rahmenschatten.",
        en: "Balanced header & crisp frame placard: two-tone 'OpenPaper Hub' wordmark, mathematically centered desktop navigation, clickable version pill beside the language toggle, streamlined headings, and clearer separation below the frame drop shadow.",
      },
    ],
  },
  {
    version: "v0.4.2",
    date: "2026-12-16",
    title: {
      de: "Kunstgalerie Randlos-Vollbild & saubere Museums-/Wikipedia-Lizenzen",
      en: "Fine Art Gallery Borderless Full-Bleed Mode & Museum/Wiki Attribution Upgrades",
    },
    summary: {
      de: "Ergänzt die Kunstgalerie um die randlose Vollbild-Ansicht ohne weiße Ränder sowie korrekte V&A-, Wikipedia- und Drittanbieter-Lizenzhinweise.",
      en: "Adds a completely borderless full-bleed artwork layout to the Fine Art Gallery alongside accurate V&A copyright, Wikipedia CC BY-SA 4.0, and third-party license notices.",
    },
    highlights: [
      {
        tag: "new",
        de: "Neuer Kunstgalerie-Modus ‚Pures Kunstwerk (Randlos · Vollflächig)‘: Füllt das gesamte E-Paper-Display ohne weiße Ränder oder Texteinblendungen (passend per Cover-Crop auf Hoch- & Querformat).",
        en: "New Fine Art Gallery mode 'Pure Artwork (Full-Bleed · Borderless)': fills the entire display edge-to-edge using proportional cover cropping with zero white borders or plaques.",
      },
      {
        tag: "fix",
        de: "Korrekte Quellen- & Rechteangaben in Kunstgalerie und Enzyklopädie: V&A-Werke zeigen das echte Museum-Copyright (statt CC0), Wikipedia & Tierporträts tragen CC BY-SA 4.0.",
        en: "Accurate attribution labels across gallery & encyclopedia screens: V&A artworks preserve museum copyright notices (no longer marked CC0) and Wikipedia screens display CC BY-SA 4.0.",
      },
      {
        tag: "improved",
        de: "Eigenständige Spectra-6-Kalibrierungswerte, portables Docker-Compose-Setup für alle Hosts und vollständige THIRD_PARTY_NOTICES.md.",
        en: "Independent Spectra-6 calibration constants, portable multi-host Docker Compose defaults, and complete THIRD_PARTY_NOTICES.md documentation.",
      },
    ],
  },
];
