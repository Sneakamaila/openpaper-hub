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
  {
    version: "v0.4.1",
    date: "2026-12-16",
    title: {
      de: "Plex Poster-Stil ‚Pures Filmplakat (Randlos)‘",
      en: "Plex Poster Layout 'Pure Movie Poster (Full-Bleed)'",
    },
    summary: {
      de: "Ergänzt das Plex Heimkino-Modul um ein randloses Vollbild-Poster ohne Rahmen oder Texteinblendungen für echte Kinoplakat-Wirkung.",
      en: "Adds a borderless edge-to-edge full-bleed movie poster layout without frames or text overlays to the Plex Cinema module.",
    },
    highlights: [
      {
        tag: "new",
        de: "Neuer Plex Poster-Stil ‚Pures Filmplakat (Randlos)‘: Füllt das gesamte E-Paper-Display nahtlos im Hoch- und Querformat (OpenPaper L & 7) ohne Balken, Plaketten oder Overlay-Text.",
        en: "New Plex Poster Layout 'Pure Movie Poster (Full-Bleed)': fills the entire E-Paper screen edge-to-edge in Portrait & Landscape (OpenPaper L & 7) with zero borders, bars, or text overlays.",
      },
      {
        tag: "improved",
        de: "Optimierte Transcode-Auflösung bei randloser Darstellung (1,25× Displaymaß), damit Kinoposter im Vollformat gestochen scharf gedithert werden.",
        en: "Higher-resolution Plex poster fetch (1.25× frame size) in full-bleed mode for crisp Spectra-6 poster dithering without upscaling artifacts.",
      },
    ],
  },
];
