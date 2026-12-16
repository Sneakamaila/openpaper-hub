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
  {
    version: "v0.4.0",
    date: "2026-12-16",
    title: {
      de: "Kunstgalerie-Modul (Met, Rijksmuseum & V&A)",
      en: "Fine Art Gallery Module (The Met, Rijksmuseum & V&A)",
    },
    summary: {
      de: "Bringt Tausende gemeinfreie Kunstwerke großer Weltmuseen kostenlos und ohne API-Key direkt auf deinen OpenPaper-Rahmen – inklusive Stil-, Künstler-, Epochen-, Werkart- & Formatfilter.",
      en: "Brings thousands of Open Access artworks from world-renowned museums to your OpenPaper frames with zero API keys required — complete with style, artist, epoch, medium, and orientation filters.",
    },
    highlights: [
      {
        tag: "new",
        de: "Neues Modul ‚Kunstgalerie (Museen)‘: Verknüpft das Metropolitan Museum (New York · CC0), Rijksmuseum (Amsterdam · CC0) und Victoria and Albert Museum (London · Nichtkommerziell).",
        en: "New 'Fine Art Gallery (Museums)' module: connects directly to The Metropolitan Museum of Art (NY · CC0), Rijksmuseum (Amsterdam · CC0), and Victoria and Albert Museum (London · Non-Commercial).",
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
];
