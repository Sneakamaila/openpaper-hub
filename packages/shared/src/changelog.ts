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
    version: "v0.3.0",
    date: "2026-12-16",
    title: {
      de: "Plex Heimkino-Poster, Arbeitsweg & Verkehr (Maps) sowie OpenPaper 7 Vorschau",
      en: "Plex Cinema Posters, Live Commute & Traffic (Maps), and OpenPaper 7 Studio Preview",
    },
    summary: {
      de: "Ergänzt OpenPaper Hub um zwei neue Wunschmodule für Plex-Filmposter und die morgendliche Pendelroute inkl. Live-Verkehr, eine OpenPaper-7-Vorschau im Studio sowie einen Konfigurations-Export.",
      en: "Introduces Plex Cinema Posters & Now Showing, Commute & Traffic Overview (Google Maps or OpenStreetMap), an interactive OpenPaper 7 Studio preview toggle, and one-click JSON config backups.",
    },
    highlights: [
      {
        tag: "new",
        de: "Neues Modul ‚Plex Heimkino & Filmposter‘: Zeigt laufende Streams (‚Läuft gerade‘ mit Fortschrittsbalken) sowie Neuzugänge oder zufällige Film-/Serienposter direkt von deinem Plex Server auf Unraid.",
        en: "New 'Plex Cinema & Movie Posters' screen: displays live Now Showing streams with progress bar, Recently Added releases, or library posters straight from your Unraid Plex Media Server.",
      },
      {
        tag: "new",
        de: "Neues Modul ‚Arbeitsweg & Verkehr (Maps)‘: Berechnet Fahrzeit, Ankunft und Verzögerung mit Kartenausschnitt & Wetter am Ziel — wahlweise per Google Maps Live-Verkehr oder kostenlos via OpenStreetMap.",
        en: "New 'Commute & Traffic (Maps)' screen: shows travel time, ETA, traffic delay banner, route map, and destination weather via Google Maps live traffic or zero-key OpenStreetMap.",
      },
      {
        tag: "improved",
        de: "Studio & Backup-Komfort: Vorlagen-Auswahl jetzt mit Symbolen & Kategorien, Umschalter zwischen OpenPaper L & OpenPaper 7 in der Live-Vorschau und sicherer Konfigurations-Export unter System.",
        en: "Studio & backup upgrades: categorized icon template picker, OpenPaper L / OpenPaper 7 live aspect-ratio preview switcher, and masked JSON config export in System & Setup.",
      },
    ],
  },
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
];
