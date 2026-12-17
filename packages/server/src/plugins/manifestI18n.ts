import type { AppLanguage, PluginFieldSchema, PluginManifest } from "@openpaper/shared";

interface FieldVariantI18n {
  label?: string;
  description?: string;
  placeholder?: string;
  options?: Record<string, string>;
}

interface FieldI18n {
  label?: string;
  description?: string;
  placeholder?: string;
  defaultValue?: unknown;
  options?: Record<string, string>;
  variants?: Record<string, FieldVariantI18n>;
}

interface GroupI18n {
  label?: string;
  description?: string;
}

interface PluginI18n {
  name: string;
  description: string;
  groups?: Record<string, GroupI18n>;
  fields: Record<string, FieldI18n>;
}

const EN_MANIFESTS: Record<string, PluginI18n> = {
  testcard: {
    name: "Spectra-6 Calibration Card",
    description:
      "High-contrast welcome and calibration test card featuring solid Spectra-6 ink bars, gradient strip, and live frame telemetry.",
    groups: {
      text: { label: "Header Text" },
      elements: { label: "Test & Diagnostic Elements" },
    },
    fields: {
      headline: { label: "Headline" },
      subtitle: {
        label: "Subtitle",
        defaultValue: "paperlesspaper OpenPaper Control Hub",
      },
      showColorBars: { label: "Show Spectra-6 color bars & gradient strip" },
      showDeviceTelemetry: { label: "Show frame status & battery telemetry" },
    },
  },
  slideshow: {
    name: "Photo Slideshow",
    description:
      "High-resolution photo gallery from a local media folder (/media) or a shared Google Photos album with museum mat and orientation filtering.",
    groups: {
      source: { label: "Photo Source" },
      layout: { label: "Framing & Caption" },
      selection: { label: "Selection & Order" },
    },
    fields: {
      source: {
        label: "Photo Source",
        options: {
          local: "Local media folder (/media)",
          "google-photos": "Shared Google Photos album",
          combined: "Combined (Local + Google Photos)",
        },
      },
      localSubfolder: {
        label: "Subfolder in /media",
        placeholder: "e.g. Vacation/2026 (empty = entire /media folder)",
      },
      googlePhotosUrl: {
        label: "Google Photos Album Link",
        description:
          "Experimental (unofficial local browser sync): Public link-shared Google Photos album. Use at your own responsibility in compliance with Google's Terms of Service and applicable image rights.",
      },
      syncIntervalMinutes: { label: "Album refresh interval (minutes)" },
      order: {
        label: "Playback Order",
        options: {
          shuffle: "Shuffle (no repeats until full cycle completes)",
          sequential: "Sequential / alphabetical",
        },
      },
      orientationFilter: {
        label: "Orientation Filter",
        options: {
          "prefer-matching": "Prefer matching orientation (Portrait/Landscape)",
          "only-matching": "Only show matching orientation",
          all: "Show all photos",
        },
      },
      fitMode: {
        label: "Framing & Layout",
        options: {
          "contain-passepartout": "Museum Mat (white border + hairline frame)",
          cover: "Full-bleed fill (Cover / Crop)",
          "contain-clean": "Fit completely (no border line)",
        },
      },
      showCaption: { label: "Show subtle photo title & capture date caption" },
      captionMode: {
        label: "Caption Content",
        options: {
          "date-and-name": "Capture date & title",
          "date-only": "Date only",
          "filename-only": "Filename only",
        },
      },
    },
  },
  artgallery: {
    name: "Fine Art Gallery (Exhibitions & Modern)",
    description:
      "Hand-curated borderless exhibition collections (Kandinsky, Mondrian, Hilma af Klint, 1960s posters, WPA, Hasui, Haeckel, CC0 architecture), optionally blended with Openverse, Pexels, Unsplash, and open museums (CMA, Met, Rijksmuseum, V&A).",
    groups: {
      collection: { label: "Exhibition & Style" },
      display: { label: "Gallery Layout & Framing" },
      filters: {
        label: "Fine Filters & Image Quality",
        description: "Artist filter, keyword search, orientation, and anti-frame quality check.",
      },
      photoApis: {
        label: "Contemporary Photo Art (optional API keys)",
        description:
          "With a free API key from Pexels (200 req/hr) or Unsplash (50 req/hr), the gallery also fetches contemporary architecture & fine-art photography. Keys are stored encrypted.",
      },
    },
    fields: {
      source: {
        label: "Art Source",
        options: {
          curated: "Curated Exhibition (100% verified borderless works · keyless · Recommended)",
          "curated-plus-live":
            "Curated Exhibition + Live Search (Openverse CC0, CMA, Pexels/Unsplash)",
          openverse: "Openverse Live Search (Rawpixel & StockSnap · CC0 Modern)",
          pexels: "Pexels Photo Art & Design (2020s · free API key)",
          unsplash: "Unsplash Photo Art & Architecture (2020s · free API key)",
          museums: "All Open Museums Combined (CMA, Met NY, Rijksmuseum, V&A)",
          cma: "Cleveland Museum of Art (CC0)",
          met: "The Metropolitan Museum of Art (New York · CC0)",
          rijksmuseum: "Rijksmuseum (Amsterdam · CC0)",
          vam: "Victoria and Albert Museum (London · Non-Commercial)",
        },
      },
      stylePreset: {
        label: "Exhibition Collection",
        description:
          "Selects one of 6 hand-curated collections or the full exhibition mix.",
        options: {
          "modern-curated": "Curated Modern (All Exhibition Highlights)",
          "modern-masters": "Modern Masters (Kandinsky, Mondrian, Klee, Klimt, af Klint)",
          "posters-graphic": "Exhibition Posters & Prints (1960s, WPA, Mucha, Paris)",
          "contemporary-modern": "Contemporary Abstract Art & Minimal Architecture",
          "japanese-prints": "Japanese Woodblock Prints (Hasui, Koson, Hokusai, Hiroshige)",
          "botanical-minimal": "Botanical Plates & Ernst Haeckel",
          "impressionism-classics": "Impressionism & Classics (Van Gogh, Monet, Rousseau, Munch)",
        },
        variants: {
          curated: {
            label: "Exhibition Collection",
            description:
              "Selects one of 6 hand-curated collections or the full exhibition mix.",
            options: {
              "modern-curated": "Curated Modern (All Exhibition Highlights)",
              "modern-masters": "Modern Masters (Kandinsky, Mondrian, Klee, Klimt, af Klint)",
              "posters-graphic": "Exhibition Posters & Prints (1960s, WPA, Mucha, Paris)",
              "contemporary-modern": "Contemporary Abstract Art & Minimal Architecture",
              "japanese-prints": "Japanese Woodblock Prints (Hasui, Koson, Hokusai, Hiroshige)",
              "botanical-minimal": "Botanical Plates & Ernst Haeckel",
              "impressionism-classics":
                "Impressionism & Classics (Van Gogh, Monet, Rousseau, Munch)",
            },
          },
          photo: {
            label: "Photo & Design Theme",
            description:
              "Controls the search topic on Pexels & Unsplash (overridden if Keyword Filter is filled).",
            options: {
              "modern-curated": "Modern Mix (Architecture & Abstract Art)",
              "contemporary-photo": "Minimalist Architecture & Geometry",
              "modern-abstract": "Abstract Color & Textures",
              "maritime-nature": "Landscape, Ocean & Nature",
              "botanical-minimal": "Botanical & Minimal Plants",
              "japanese-prints": "Japanese Aesthetics & Minimalism",
              "street-pop": "Street Art, Murals & Pop Graphic",
            },
          },
          openverse: {
            label: "Search Theme (CC0)",
            description:
              "Chooses verified CC0 search queries on Openverse (Rawpixel & StockSnap).",
            options: {
              "modern-curated": "Modern CC0 Mix (Abstract, Posters, Architecture)",
              "modern-abstract": "Abstract Modern & Painting",
              "posters-graphic": "Vintage, Bauhaus & Graphic Posters",
              "contemporary-photo": "Minimalist Architecture",
              "japanese-prints": "Japanese Woodblock Prints",
              "botanical-minimal": "Botanical Prints & Flora",
            },
          },
          museums: {
            label: "Style / Movement",
            description: "Filters open museum collections by artistic movement and period.",
            options: {
              "modern-curated": "Modern & Highlights (Curated)",
              "modern-abstract": "Modern & Abstract Art (1900+)",
              "posters-graphic": "Posters, Art Deco & Graphic Design",
              impressionism: "Impressionism (1860–1920)",
              "japanese-prints": "Japanese Woodblock Prints (Ukiyo-e)",
              "botanical-minimal": "Botanical, Flowers & Still Life",
              "baroque-dutch": "Dutch Masters & Baroque (1590–1720)",
              romanticism: "Romanticism & Landscape Painting",
              renaissance: "Renaissance (1400–1600)",
              all: "All Periods & Styles",
            },
          },
        },
      },
      selectionMode: {
        label: "Rotation Cadence",
        options: {
          rotate: "Change on every refresh (anti-repeat deck)",
          daily: "Daily Masterpiece (rotates once per day)",
        },
      },
      layoutStyle: {
        label: "Gallery Layout",
        options: {
          "artwork-fullbleed": "Pure Artwork (Full-Bleed · Borderless · Recommended)",
          "gallery-full": "Gallery Full-Frame (Subtle Signature Footer)",
          "museum-plaque": "Museum Exhibition (Framed Artwork + Plaque)",
          "catalog-card": "Exhibition Catalog Plate (Details & Curatorial Note)",
        },
      },
      frameFit: {
        label: "Artwork Framing",
        options: {
          contain: "Full uncropped painting inside museum mat (Recommended)",
          cover: "Fill entire frame area (may crop edges)",
        },
      },
      showDescription: {
        label: "Show short museum wall description / context note",
      },
      showQrCode: {
        label: "Show QR code linking to official source page",
      },
      orientationFilter: {
        label: "Orientation Matching (Portrait / Landscape)",
        options: {
          "prefer-matching": "Prefer matching orientation (Portrait / Landscape)",
          "only-matching": "Only allow matching orientation",
          all: "Show all orientations",
        },
      },
      artistQuery: {
        label: "Artist Filter (optional)",
        placeholder: "e.g. Kandinsky, Mondrian, Klee, Mucha, Hasui, Haeckel",
        description:
          "Separate multiple artist names with commas. Leave blank for the full collection.",
        variants: {
          museums: {
            placeholder: "e.g. Monet, Van Gogh, Vermeer, Rembrandt, Hokusai",
            description:
              "Separate multiple artist names with commas. Filters open museum collections.",
          },
        },
      },
      searchQuery: {
        label: "Subject / Keyword Filter (optional)",
        placeholder: "e.g. minimalist architecture, poster, ocean, yellowstone",
        description: "Filters curated titles/descriptions or serves as a live search keyword.",
        variants: {
          photo: {
            placeholder: "e.g. minimalist architecture, colorful abstract, ocean",
            description:
              "Free English search query (overrides the selected Photo & Design Theme above).",
          },
        },
      },
      studioBorderFilter: {
        label: "Anti-“Frame-in-a-Frame” Filter Active",
        description:
          "Automatically detects photographed frames against dark museum studio backdrops on live sources and skips to clean artworks.",
      },
      pexelsApiKey: {
        label: "Pexels API Key (optional, encrypted)",
        placeholder: "Free key from pexels.com/api (200 req/hr)",
        description: "Stored encrypted and never written into logs or cache keys.",
      },
      unsplashAccessKey: {
        label: "Unsplash Access Key (optional, encrypted)",
        placeholder: "Free key from unsplash.com/developers (50 req/hr)",
        description: "Stored encrypted and never written into logs or cache keys.",
      },
    },
  },
  weather: {
    name: "Weather (Open-Meteo)",
    description:
      "Accurate local forecast without API keys, featuring an 18-hour temperature/rain curve and multi-day outlook.",
    groups: {
      location: { label: "Location & Forecast Range" },
      display: { label: "Display Options" },
      coordinates: {
        label: "Manual Coordinates",
        description:
          "Only needed if your city name is ambiguous (0 = automatic geocoding).",
      },
    },
    fields: {
      location: {
        label: "Location / City",
        placeholder: "e.g. Berlin, Munich, London",
      },
      latitude: { label: "Latitude (optional, 0 = automatic)" },
      longitude: { label: "Longitude (optional, 0 = automatic)" },
      forecastDays: { label: "Forecast Days" },
      showHourlyChart: { label: "Show 18-hour temperature & rain chart" },
      showDetails: { label: "Feels-like temp, wind speed, humidity & sun times" },
    },
  },
  newspaper: {
    name: "Newspaper (Front Page / RSS)",
    description:
      "Classic broadsheet front page built from any RSS/Atom feeds with lead photo, summaries, and weather ear box.",
    groups: {
      feeds: { label: "News Feeds" },
      masthead: { label: "Masthead" },
      weather: { label: "Weather Box" },
    },
    fields: {
      mastheadTitle: {
        label: "Masthead Title",
        defaultValue: "THE MORNING DISPATCH",
      },
      mastheadSubtitle: {
        label: "Subtitle",
        defaultValue: "Independent Daily Briefing · World, Business & Tech",
      },
      feedUrls: {
        label: "RSS / Atom Feed URLs (one per line)",
        defaultValue: "https://feeds.bbci.co.uk/news/world/rss.xml",
        description: "Supports multiple feeds merged chronologically.",
      },
      maxArticles: { label: "Number of Articles on Front Page" },
      showLeadPhoto: { label: "Show lead article photo" },
      showWeatherBox: { label: "Show top-right weather box" },
      weatherLocation: { label: "Weather Location" },
    },
  },
  calendar: {
    name: "Calendar (iCal / ICS)",
    description:
      "Multi-calendar agenda, weekly, or monthly wall view for Google, Apple iCloud, Nextcloud, or custom ICS feeds with optional German public holidays.",
    groups: {
      view: { label: "View & Title" },
      calendarsMain: {
        label: "Calendar Sources (iCal / ICS)",
        description:
          "Add your ICS/webcal links (Google, Apple iCloud, Nextcloud). All URLs are stored encrypted.",
      },
      calendarsMore: {
        label: "Additional Calendars 3 & 4",
        description:
          "Optional extra calendars in Green and Yellow (e.g., waste pickup or family).",
      },
      holidays: { label: "Public Holidays" },
    },
    fields: {
      title: { label: "Calendar Title", defaultValue: "Family Calendar" },
      viewMode: {
        label: "View Mode",
        options: {
          agenda: "Agenda (Upcoming Events)",
          month: "Monthly Wall Calendar",
          week: "7-Day Weekly Planner",
        },
      },
      daysAhead: { label: "Agenda Lookahead (days)" },
      showGermanHolidays: { label: "Show German public holidays" },
      bundesland: {
        label: "German Federal State (regional holidays)",
        options: {
          "DE-ALL": "Nationwide holidays only",
          BW: "Baden-Württemberg",
          BY: "Bavaria",
          BE: "Berlin",
          BB: "Brandenburg",
          HB: "Bremen",
          HH: "Hamburg",
          HE: "Hesse",
          MV: "Mecklenburg-Vorpommern",
          NI: "Lower Saxony",
          NW: "North Rhine-Westphalia",
          RP: "Rhineland-Palatinate",
          SL: "Saarland",
          SN: "Saxony",
          ST: "Saxony-Anhalt",
          SH: "Schleswig-Holstein",
          TH: "Thuringia",
        },
      },
      cal1Name: { label: "Calendar 1 Name (Blue)", defaultValue: "Personal" },
      cal1Url: {
        label: "Calendar 1 ICS URL (encrypted)",
        placeholder: "https://... or webcal://...",
      },
      cal2Name: { label: "Calendar 2 Name (Red)", defaultValue: "Work" },
      cal2Url: { label: "Calendar 2 ICS URL (encrypted)" },
      cal3Name: { label: "Calendar 3 Name (Green)", defaultValue: "Waste / Home" },
      cal3Url: { label: "Calendar 3 ICS URL (encrypted)" },
      cal4Name: { label: "Calendar 4 Name (Yellow)", defaultValue: "Family" },
      cal4Url: { label: "Calendar 4 ICS URL (encrypted)" },
    },
  },
  wikipedia: {
    name: "Wikipedia · Featured Article",
    description:
      "Daily Wikipedia Featured Article in an editorial encyclopedia layout with photo, 'On This Day' history, and QR code.",
    groups: {
      source: { label: "Edition" },
      elements: { label: "Page Elements" },
    },
    fields: {
      language: {
        label: "Wikipedia Edition",
        options: {
          auto: "Follow system language (DE / EN)",
          de: "German (de.wikipedia.org)",
          en: "English (en.wikipedia.org)",
        },
      },
      showImage: { label: "Include article photograph" },
      showOnThisDay: { label: "Show historical 'On This Day' events" },
      showQrCode: { label: "Show QR code to full article" },
    },
  },
  animal: {
    name: "Animal of the Day (Encyclopedia)",
    description:
      "Natural history plate featuring 60 curated species with live Wikipedia photograph, profile stats, IUCN status & fun fact.",
    groups: {
      selection: { label: "Selection Cadence" },
      elements: { label: "Plate Elements" },
    },
    fields: {
      selectionMode: {
        label: "Selection Mode",
        options: {
          daily: "Rotates daily (Animal of the Day)",
          random: "Random on every refresh",
        },
      },
      showFunFact: { label: "Show 'Did You Know?' box" },
      showConservationStatus: { label: "Show conservation status badge (e.g. Endangered)" },
      showQrCode: { label: "Show QR code to Wikipedia entry" },
    },
  },
  plex: {
    name: "Plex Cinema & Movie Posters",
    description:
      "Showcases live 'Now Showing' streams with playback progress or rotating recently-added and library movie posters straight from your Plex Media Server.",
    groups: {
      connection: { label: "Plex Connection" },
      content: { label: "Content Selection" },
      display: { label: "Poster Style & Details" },
    },
    fields: {
      serverUrl: {
        label: "Plex Server URL",
        placeholder: "http://192.168.1.100:32400",
      },
      plexToken: {
        label: "Plex Token (encrypted)",
        placeholder: "Paste your X-Plex-Token",
        description: "Personal X-Plex-Token for LAN access (stored encrypted).",
      },
      mode: {
        label: "Display Mode",
        options: {
          "now-playing-or-recent": "Prefer Now Showing (fallback to Recently Added)",
          "recently-added": "Rotate through Recently Added",
          "random-library": "Random poster from library",
        },
      },
      mediaType: {
        label: "Media Filter",
        options: {
          all: "Movies & TV Shows",
          movie: "Movies only",
          show: "TV Shows only",
        },
      },
      librarySection: {
        label: "Library Filter (optional)",
        placeholder: "e.g. Movies or 4K (empty = all)",
      },
      layoutStyle: {
        label: "Poster Layout",
        options: {
          "cinema-marquee": "Cinema Marquee (Poster + Details)",
          "gallery-poster": "Gallery Poster + Compact Plaque",
          "poster-fullbleed": "Pure Movie Poster (Full-Bleed)",
        },
      },
      unwatchedOnly: { label: "Show unwatched titles only" },
      showRating: { label: "Show rating badge (★)" },
      showTagline: { label: "Show tagline / short synopsis" },
      showViewerInfo: { label: "Show playback device & viewer name" },
    },
  },
  commute: {
    name: "Commute & Traffic (Maps)",
    description:
      "Morning commute overview with travel time, ETA, route map & destination weather — supports live Google Maps traffic or zero-key OpenStreetMap routing.",
    groups: {
      route: { label: "Route & Travel Mode" },
      display: { label: "Display & Extras" },
      liveTraffic: {
        label: "Live Traffic · Google Maps",
        description:
          "Leave empty to use free zero-key OpenStreetMap routing automatically.",
      },
    },
    fields: {
      title: { label: "Headline", defaultValue: "Morning Commute" },
      originLabel: { label: "Short Origin Label", defaultValue: "Home" },
      origin: {
        label: "Origin Address",
        placeholder: "e.g. 123 Main St, Berlin",
      },
      destinationLabel: { label: "Short Destination Label", defaultValue: "Work" },
      destination: {
        label: "Destination Address",
        placeholder: "e.g. Alexanderplatz 1, 10178 Berlin",
      },
      travelMode: {
        label: "Travel Mode",
        options: {
          DRIVE: "Drive (includes live traffic with Google Maps)",
          BICYCLE: "Bicycle",
          WALK: "Walk",
          TRANSIT: "Public Transit (requires Google Maps key)",
        },
      },
      googleMapsApiKey: {
        label: "Google Maps API Key (optional, encrypted)",
        placeholder: "Leave blank for free OpenStreetMap",
        description:
          "With key (Routes API + Maps Static API): live Google Maps traffic delays. Blank: zero-key OpenStreetMap routing without live traffic.",
      },
      showAlternatives: { label: "Show alternative routes for comparison" },
      showWeatherStrip: { label: "Show current weather at destination" },
    },
  },
  openintegration: {
    name: "paperlesspaper Open Integration",
    description:
      "Loads and renders any compatible paperlesspaper Open Integration (config.json + renderPage via postMessage protocol) locally on your frame.",
    groups: {
      integration: { label: "Open Integration Source" },
      settings: {
        label: "Settings & Content Push",
        description: "Optional JSON settings plus optional push text for the integration.",
      },
      advanced: {
        label: "Appearance & Timeout",
        description: "Preferred color scheme and maximum render timeout for dynamic web apps.",
      },
    },
    fields: {
      manifestUrl: {
        label: "Manifest URL (config.json)",
        placeholder: "https://integrations.paperlesspaper.de/quote/config.json",
        description: "Public HTTP/HTTPS URL of a paperlesspaper Open Integration (config.json).",
      },
      settingsJson: {
        label: "Integration Settings (JSON)",
        placeholder: '{"index": 7}',
        description:
          "Optional key/value object merged on top of the manifest's nativeSettings.",
      },
      customContentText: {
        label: "Optional Push Text (integrationContent)",
        placeholder: "e.g. Short note or shopping reminder",
        description:
          "Delivered via postMessage to integrations that support integrationContent.",
      },
      colorTheme: {
        label: "Preferred Color Scheme",
        options: {
          light: "Light (E-Paper optimized · Recommended)",
          dark: "Dark (Dark Mode)",
        },
      },
      waitTimeoutMs: { label: "Max Render Wait Timeout (ms)" },
    },
  },
};

export function localizeManifest(manifest: PluginManifest, lang: AppLanguage): PluginManifest {
  if (lang === "de") return manifest;
  const spec = EN_MANIFESTS[manifest.id];
  if (!spec) return manifest;

  const localizedFields: PluginFieldSchema[] = manifest.fields.map((field) => {
    const fSpec = spec.fields[field.key];
    if (!fSpec) return field;
    return {
      ...field,
      label: fSpec.label ?? field.label,
      description: fSpec.description ?? field.description,
      placeholder: fSpec.placeholder ?? field.placeholder,
      defaultValue: fSpec.defaultValue !== undefined ? fSpec.defaultValue : field.defaultValue,
      options: field.options?.map((opt) => ({
        ...opt,
        label: fSpec.options?.[opt.value] ?? opt.label,
      })),
      variants: field.variants?.map((variant) => {
        const vSpec = fSpec.variants?.[variant.id];
        if (!vSpec) return variant;
        return {
          ...variant,
          label: vSpec.label ?? variant.label,
          description: vSpec.description ?? variant.description,
          placeholder: vSpec.placeholder ?? variant.placeholder,
          options: variant.options?.map((opt) => ({
            ...opt,
            label: vSpec.options?.[opt.value] ?? opt.label,
          })),
        };
      }),
    };
  });

  const localizedGroups = manifest.groups?.map((group) => {
    const gSpec = spec.groups?.[group.id];
    if (!gSpec) return group;
    return {
      ...group,
      label: gSpec.label ?? group.label,
      description: gSpec.description ?? group.description,
    };
  });

  return {
    ...manifest,
    name: spec.name,
    description: spec.description,
    groups: localizedGroups,
    fields: localizedFields,
  };
}
