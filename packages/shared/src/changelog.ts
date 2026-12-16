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
  {
    version: "v0.4.0",
    date: "2026-12-16",
    title: {
      de: "Kunstgalerie-Modul (Met, Rijksmuseum & V&A · CC0)",
      en: "Fine Art Gallery Module (The Met, Rijksmuseum & V&A · CC0)",
    },
    summary: {
      de: "Bringt Tausende gemeinfreie Kunstwerke großer Weltmuseen kostenlos und ohne API-Key direkt auf deinen OpenPaper-Rahmen – inklusive Stil-, Künstler-, Epochen-, Werkart- & Formatfilter.",
      en: "Brings thousands of public-domain (CC0) artworks from world-renowned museums to your OpenPaper frames with zero API keys required — complete with style, artist, epoch, medium, and orientation filters.",
    },
    highlights: [
      {
        tag: "new",
        de: "Neues Modul ‚Kunstgalerie (Museen · CC0)‘: Verknüpft das Metropolitan Museum (New York), Rijksmuseum (Amsterdam) und Victoria and Albert Museum (London) — einzeln oder kombiniert abrufbar.",
        en: "New 'Fine Art Gallery (CC0 Museums)' module: connects directly to The Metropolitan Museum of Art (NY), Rijksmuseum (Amsterdam), and Victoria and Albert Museum (London) individually or combined.",
      },
      {
        tag: "new",
        de: "Umfangreiche Kuratierungs-Filter: 12 Stilrichtungen (Impressionismus, Renaissance, Ukiyo-e, Niederländische Meister, Jugendstil…), Epochen, Werkarten, freie Künstler-/Motivsuche sowie Hoch-/Querformat-Abgleich.",
        en: "Rich curation filters: 12 art style presets (Impressionism, Renaissance, Ukiyo-e, Dutch Golden Age, Art Nouveau…), epochs, mediums, artist & keyword search, plus Portrait/Landscape frame matching.",
      },
      {
        tag: "improved",
        de: "Drei Galerie-Darstellungen im ‚Editorial Hybrid‘-Schliff: Museums-Ausstellung (Gemälde + Plakette & QR-Code), Maximales Kunstwerk (nur Signaturzeile) und Katalogseite mit Werkbeschreibung.",
        en: "Three museum-grade E-Ink layouts: Museum Exhibition (framed painting + wall plaque & QR), Gallery Full-Frame (subtle signature footer), and Exhibition Catalog Plate with curatorial notes.",
      },
    ],
  },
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
];
