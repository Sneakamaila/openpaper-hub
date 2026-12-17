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
    version: "v0.5.2",
    date: "2026-12-17",
    title: {
      de: "Quellenabhängiges Stil- & Themen-Dropdown in der Kunstgalerie",
      en: "Source-Adaptive Style & Theme Selector in Fine Art Gallery",
    },
    summary: {
      de: "Das Auswahlfeld unterhalb der Kunst-Quelle passt Beschriftung und Optionen jetzt automatisch an Kuratierte Ausstellungen, Pexels/Unsplash-Fotokunst, Openverse CC0 oder offene Museen an.",
      en: "The style selector in the Fine Art Gallery now dynamically adapts its label, description, and options to match Curated Exhibitions, Pexels/Unsplash photography, Openverse CC0, or open museum APIs.",
    },
    highlights: [
      {
        tag: "improved",
        de: "Kontextabhängiges Stil-Dropdown: Zeigt bei Pexels & Unsplash passende Foto-/Design-Themen, bei Openverse geprüfte CC0-Suchthemen, bei Museen historische Stilrichtungen (Barock, Romantik, Renaissance, Impressionismus) und bei kuratierten Sammlungen die 6 handverlesenen Ausstellungen.",
        en: "Context-aware dropdown variants: displays curated collections for curated mode, photography/architecture themes for Pexels & Unsplash, CC0 search themes for Openverse, and historical movements/periods for museum sources.",
      },
      {
        tag: "fix",
        de: "Automatische Konfig-Übernahme beim Quellenwechsel: Beim Umschalten der Kunst-Quelle ordnet das Dashboard den bisherigen Stil nahtlos der passendsten Kategorie zu, und der Server behält quellspezifische Stile beim Speichern unverändert bei.",
        en: "Seamless value reconciliation & persistence fix: switching art sources automatically maps compatible themes across variants and preserves non-curated presets on save.",
      },
    ],
  },
  {
    version: "v0.5.1",
    date: "2026-12-17",
    title: {
      de: "Kuratierte Ausstellungs-Galerie, Openverse-Reparatur & Pexels-Integration",
      en: "Curated Exhibition Gallery, Openverse Fix & Pexels Integration",
    },
    summary: {
      de: "Ersetzt die generativen Platzhalter vollständig durch über 60 handkuratierte, randlose Kunstwerke in sechs Ausstellungs-Kollektionen (Kandinsky, Mondrian, Hilma af Klint, 1960er-Plakate, WPA, Hasui, Haeckel & CC0-Architektur), behebt die Openverse-401/429-Blockade und ergänzt Pexels als optionale Fotokunst-Quelle.",
      en: "Replaces generative fallbacks with 60+ hand-curated borderless artworks across six exhibition collections, resolves the Openverse 401/429 query bug, and adds optional Pexels contemporary photography.",
    },
    highlights: [
      {
        tag: "new",
        de: "6 kuratierte Ausstellungs-Kollektionen ohne API-Key: Klassische Moderne, Design-Plakate (1960er, WPA, Mucha, Paris), Zeitgenössische Abstraktion & Architektur, Japanische Farbholzschnitte (Hasui, Koson), Botanik & Ernst Haeckel sowie Impressionismus & Klassiker.",
        en: "6 keyless curated exhibition collections: Modern Masters, 1960s/WPA/Mucha Posters, Contemporary Abstract & Minimalist Architecture, Japanese Woodblocks (Hasui, Koson), Botanical & Haeckel Plates, and Impressionism Classics.",
      },
      {
        tag: "fix",
        de: "Openverse HTTP-401/429-Fix & ehrliches Fallback-Verhalten: Nutzt jetzt konsequent page_size=18 sowie maximal eine gecachte Suchanfrage pro Abruf und schiebt bei Fehlern oder fehlendem API-Key keine synthetischen Grafiken mehr unter.",
        en: "Fixes Openverse HTTP 401/429 errors: limits anonymous requests cleanly to page_size=18 with a single cached query per refresh and removes silent synthetic graphic fallbacks.",
      },
      {
        tag: "new",
        de: "Optionale Pexels- & Unsplash-Fotokunst: Beide API-Keys lassen sich verschlüsselt für moderne 2020er-Fotografie und Architektur hinterlegen; bestehende Konfigurationen werden automatisch migriert.",
        en: "Optional Pexels & Unsplash photography: encrypted API-key support for contemporary 2020s art & architecture with automatic migration of legacy saved configurations.",
      },
    ],
  },
  {
    version: "v0.5.0",
    date: "2026-12-17",
    title: {
      de: "Moderne Kunstgalerie 2.0: Generativ-Studio, Openverse CC0, Cleveland Museum, Unsplash & Anti-Rahmen-Filter",
      en: "Modern Fine Art Gallery 2.0: Generative Studio, Openverse CC0, Cleveland Museum, Unsplash & Studio-Border Filter",
    },
    summary: {
      de: "Komplett modernisierte Kunstgalerie für Spectra-6 E-Paper: kombiniert moderne Open-Access-Museen & zeitgenössische Kunst mit einem eingebauten 6-Farb-Generativ-Studio (Bauhaus bis Op-Art) und filtert abfotografierte Bilderrahmen vor dunklen Studio-Hintergründen automatisch aus.",
      en: "Redesigned Modern Art Gallery for Spectra-6 displays: blends contemporary & modernist open-access collections with an offline 6-pigment Generative Studio (Bauhaus to Op-Art) and automatically skips dark studio frame photos.",
    },
    highlights: [
      {
        tag: "new",
        de: "OpenPaper Generativ-Studio (100 % Offline · Spectra-6 nativ): 6 kuratierte Stilwelten (Bauhaus & Konstruktivismus, De Stijl / Mondrian, Mid-Century & Matisse Cut-Outs, Schweizer Ausstellungsplakat, Color Field & Op-Art) als gestochen scharfe reine 6-Farb-Grafiken ohne Dithering-Rauschen.",
        en: "OpenPaper Generative Studio (100% Offline · Native Spectra-6): 6 curated geometric movements (Bauhaus, De Stijl / Mondrian, Mid-Century Cut-Outs, Swiss Poster, Color Field & Op-Art) rendered directly in pure Spectra-6 pigment tones with zero dithering noise.",
      },
      {
        tag: "new",
        de: "Neue moderne Quellen & Stile: Openverse (Rawpixel & StockSnap CC0/PDM für Kandinsky, Mondrian, Mucha, Street Art & Architektur), Cleveland Museum of Art (CC0) sowie optionale Unsplash Fotokunst per verschlüsseltem Access Key.",
        en: "New modern collections: Openverse (Rawpixel & StockSnap CC0/PDM), Cleveland Museum of Art (CC0), and optional Unsplash contemporary photography via encrypted Access Key.",
      },
      {
        tag: "improved",
        de: "Anti-„Rahmen-im-Rahmen“-Schutz & Randlos-Standard: Erkennt abfotografierte Zierrahmen vor dunklem Samt-Hintergrund per Randpixel- und Metadatenanalyse (auch Miniaturen, Vasen & Clipart), weicht auf den nächsten sauberen Treffer aus und nutzt standardmäßig die randlose Vollbild-Darstellung.",
        en: "Anti-“Frame-in-a-Frame” quality gate & borderless default: automatically detects photographed frames against dark studio backdrops as well as miniatures, decorative objects & clipart, skipping cleanly to the next candidate.",
      },
    ],
  },
];
