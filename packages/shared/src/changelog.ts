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
];
