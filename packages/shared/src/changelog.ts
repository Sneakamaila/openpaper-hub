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
    version: "v0.6.0",
    date: "2026-12-17",
    title: {
      de: "Spectra-6 Imaging 2.0 (epdoptimize 1.4), Open Integration Bridge, Tasten-Steuerung & Spontan senden",
      en: "Spectra-6 Imaging 2.0 (epdoptimize 1.4), Open Integration Bridge, Button Actions & Quick Send",
    },
    summary: {
      de: "Bringt die Bildberechnung auf das offizielle epdoptimize-1.4-Niveau (Convex-Hull-Gamut-Schutz, Sierra-3, Blue Noise, Text-Kantenschutz & Auto-Erkennung), ergänzt das offizielle „Open Integration“-Plugin, modellspezifische DKE-Panel-Profile für OpenPaper L & 7, konfigurierbare Tasten-Aktionen und „Spontan ans Display senden“ per Drag & Drop.",
      en: "Upgrades Spectra-6 image processing to epdoptimize 1.4 standards (convex-hull gamut projection, Sierra-3, Blue Noise, edge protection & Auto preset), adds the official Open Integration plugin, model-specific DKE panel palettes for OpenPaper L & 7, button-wakeup actions, and drag-and-drop Quick Send.",
    },
    highlights: [
      {
        tag: "new",
        de: "Spectra-6 Pipeline 2.0: Signierte Fließkomma-Fehlerverteilung, Convex-Hull-Gamut-Projektion gegen weiße/schwarze Streupunkte, Sierra-3 & 64×64 Blue Noise, CIELAB/Chroma-Farbabgleich, räumlicher Text-/Grafikschutz sowie neuer „Automatisch“-Modus.",
        en: "Spectra-6 Pipeline 2.0: signed floating-point error buffers, convex-hull gamut projection for spotless whites/blacks, Sierra-3 & 64×64 Blue Noise dithering, CIELAB/Chroma matching, spatial text & UI protection, and a new Automatic preset.",
      },
      {
        tag: "new",
        de: "Open Integration Plugin (#11): Bindet beliebige lokale oder offizielle paperlesspaper Open Integrations lokal über Chromium inkl. Konfigurations-JSON und Loading-Marker ein.",
        en: "Open Integration Plugin (#11): renders any paperlesspaper Open Integration URL locally through Chromium with full postMessage settings injection and loading markers.",
      },
      {
        tag: "new",
        de: "Spontan senden (Quick Send) & Button-Aktionen: Beliebiges Foto oder Notiz per Drag & Drop temporär auf jeden Rahmen laden; Verhalten der Gerätetaste (Rotieren, Neu laden, Beibehalten) inkl. 10-Sekunden-Entprellung pro Rahmen einstellbar.",
        en: "Drag & Drop Quick Send & Button Actions: temporarily send any image directly to a frame via Web UI or REST API, and configure physical button wakeups (advance rotation, refresh, or keep) with 10s duplicate-GET debounce.",
      },
      {
        tag: "improved",
        de: "Modellspezifische DKE-Paletten & OpenPaper-Details: Eigene kalibrierte Panel-Profile und exakte Außenmaße für OpenPaper L (319×395 mm, „Ahorn natur“) und OpenPaper 7 (180×240 mm) sowie 4,00-V-Abschaltwarnung und 2×-Reset-Hinweis.",
        en: "Model-specific DKE palettes & hardware specs: measured Spyder Checkr palettes and exact outer dimensions for OpenPaper L (319×395 mm, Natural Maple) and OpenPaper 7 (180×240 mm), plus 4.00 V cutoff alerts and 2× Reset setup tip.",
      },
    ],
  },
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
];
