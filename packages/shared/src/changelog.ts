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
    version: "v0.6.2",
    date: "2026-12-17",
    title: {
      de: "Intelligente Satzgrenzen-Kürzung & großzügigere Textbudgets",
      en: "Sentence-Aware Prose Truncation & Balanced Editorial Text Budgets",
    },
    summary: {
      de: "Fließtexte bei Tier des Tages, Wikipedia, Tageszeitung, Plex und Kunstgalerie brechen nicht mehr abrupt mitten im Satz ab, sondern enden sauber an vollständigen Satzgrenzen (inkl. Schutz für Abkürzungen und Daten) und nutzen verfügbaren Platz besser aus.",
      en: "Editorial prose across Animal of the Day, Wikipedia, Newspaper, Plex, and Fine Art Gallery now truncates cleanly at complete sentence boundaries (preserving abbreviations and ordinal dates) with expanded layout budgets.",
    },
    highlights: [
      {
        tag: "new",
        de: "Satzbasierte Fließtext-Kürzung (truncateProse): Erkennt vollständige Sätze inkl. Schutz für Abkürzungen (z. B., Dr., Chr., u. a., e.g.) und Ordinaldaten (17. Dezember, 19. Jahrhundert) sowie Fallback auf saubere Teilsatz-Grenzen (; / –).",
        en: "Sentence-aware truncation (truncateProse): ends at full grammatical sentences while respecting abbreviations (e.g., Dr., z. B.) and ordinal dates, falling back gracefully to independent clause boundaries.",
      },
      {
        tag: "improved",
        de: "Erweiterte Textbudgets & sauberer Rest-Schutz: Tier des Tages (bis 650 Zeichen Hochformat), Wikipedia, Zeitung, Plex und Kunstgalerie nutzen den vorhandenen Kartenplatz deutlich besser; Fallbacks schneiden lose Konjunktionen/Artikel (und…, der…) automatisch ab.",
        en: "Expanded editorial text budgets & clean fallback stripping: enlarges prose limits across Animal, Wikipedia, Newspaper, Plex, and Art Gallery cards while stripping dangling articles or conjunctions from short headline truncations.",
      },
    ],
  },
  {
    version: "v0.6.1",
    date: "2026-12-17",
    title: {
      de: "3-stufige automatische Spectra-6-Bildrettung & S/W-Stichschutz",
      en: "3-Stage Automatic Spectra-6 Photo Rescue & Monochrome Halftoning",
    },
    summary: {
      de: "Erkennt blasse Pergament-/Sepia-Zeichnungen, Stiche und kontrastarme Motive isoliert vor der Texteinbettung und fängt Kontrastverluste oder Gelb-Kollaps nach dem Dithering über ein automatisches Quality Gate ab — bei unveränderten Farbfotos und gestochen scharfer Typografie.",
      en: "Automatically diagnoses and rescues faded parchment drawings, engravings, and low-contrast photos before HTML embedding as well as via a post-dither quality gate — leaving healthy color photographs and crisp UI typography completely untouched.",
    },
    highlights: [
      {
        tag: "new",
        de: "Stufe 1+2 Foto-Diagnose & Papierhüllkurve: Neutralisiert vergilbten Papierstich inkl. abgedunkelter Ränder per lokaler 85.-Perzentil-Hüllkurve, vertieft Tuschlinien zum echten Schwarz und erhält echte rote/blaue Farb-Akzente selektiv (z. B. Buchmalerei).",
        en: "Stage 1+2 Photo Diagnosis & Paper Envelope: flattens uneven parchment lighting via a coarse 85th-percentile envelope, restores true black ink depth, and preserves vivid colored accents (such as rubricated seals).",
      },
      {
        tag: "new",
        de: "Stufe 3 Quality Gate & 2-Farb-S/W-Schutz: Prüft nach dem Dithering Konturerhalt und Gelb-Anteil auf einem 120-px-Betrachtungsraster und wechselt bei Bedarf automatisch in einen luminanzpriorisierten Rettungspass ohne RGB-Fehltupfer.",
        en: "Stage 3 Post-Dither Quality Gate & 2-Ink B&W Guard: evaluates structural contrast retention and yellow flooding after dithering and triggers a luminance-first rescue pass plus neutral 2-ink B&W halftoning when needed.",
      },
      {
        tag: "improved",
        de: "Neuer UI-Schalter & ausgewogene Editorial-Hybrid-Vorgaben: Option „Intelligente Bildrettung (Auto)“ in den Modulen ergänzt sowie Helligkeit/Sättigung in Text-&-Foto-Layouts entschärft.",
        en: "Smart Image Rescue UI switch & tuned Editorial Hybrid defaults: adds an opt-out switch per module under Advanced Fine-Tuning and tones down blind exposure/saturation boosts on mixed HTML cards.",
      },
    ],
  },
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
];
