import type { AppLanguage, PluginFieldSchema, PluginManifest } from "@openpaper/shared";

interface FieldI18n {
  label?: string;
  description?: string;
  placeholder?: string;
  defaultValue?: unknown;
  options?: Record<string, string>;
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
    name: "Fine Art Gallery (Modern & Museums)",
    description:
      "Curates modern art, Bauhaus, contemporary photography, the built-in Spectra-6 Generative Studio, and open museum collections (CMA, Openverse CC0, Met NY, Rijksmuseum, V&A, optional Unsplash).",
    groups: {
      collection: { label: "Collection & Style" },
      display: { label: "Gallery Layout & Framing" },
      filters: {
        label: "Fine Filters & Image Quality",
        description:
          "Narrow down by artist name, motif keyword, studio-border filter, or epoch.",
      },
      unsplashApi: {
        label: "Unsplash Photo Art (optional)",
        description:
          "With a free Access Key (unsplash.com/developers), the gallery also fetches contemporary 2020s fine-art photography. Stored encrypted.",
      },
    },
    fields: {
      source: {
        label: "Art Source",
        options: {
          "modern-mix":
            "Modern Art Mix (Openverse CC0, CMA, Generative Studio · Recommended)",
          generative:
            "OpenPaper Generative Studio (Bauhaus · Op-Art · 100% Offline CC0)",
          openverse: "Openverse Curated (Rawpixel & StockSnap · CC0 Modern & Photo)",
          cma: "Cleveland Museum of Art (CC0 · Modern & Design)",
          unsplash: "Unsplash Photo Art & Design (Contemporary · API Key)",
          all: "All Sources Combined (Modern, Classics & Generative Studio)",
          met: "The Metropolitan Museum of Art (New York · CC0)",
          rijksmuseum: "Rijksmuseum (Amsterdam · CC0)",
          vam: "Victoria and Albert Museum (London · Non-Commercial)",
        },
      },
      stylePreset: {
        label: "Art Style & Theme",
        options: {
          "modern-curated": "Curated Modern (Abstract, Bauhaus & Photo Art)",
          "bauhaus-geometric": "Bauhaus & Constructivism (Kandinsky, Mondrian)",
          "modern-abstract": "Modern & Abstract Painting",
          "midcentury-minimal": "Mid-Century Modern & Minimalism",
          "contemporary-photo": "Modern Architecture & Photo Art",
          "street-pop": "Street Art, Murals & Pop Graphic",
          "posters-artdeco": "Art Deco & Exhibition Posters",
          "ukiyo-e": "Japanese Woodblock Prints (Ukiyo-e / Hokusai)",
          "still-life-botanical": "Botanical & Modern Floral Art",
          "maritime-nature": "Maritime, Landscape & Nature",
          impressionism: "Impressionism (Monet, Degas, Renoir…)",
          romanticism: "Romanticism & Landscapes",
          "baroque-dutch": "Dutch Golden Age & Baroque (Rembrandt, Vermeer)",
          renaissance: "Renaissance",
          portraits: "Portraits & Figure Studies",
          "classical-ancient": "Antiquity & Classical Art",
          "art-nouveau": "Art Nouveau & Historic Posters (Mucha…)",
          all: "All Styles (Mixed)",
        },
      },
      generativeStyle: {
        label: "Generative Style (Spectra-6 Studio)",
        options: {
          all: "All Studio Styles Mixed",
          bauhaus: "Bauhaus & Constructivism",
          mondrian: "De Stijl / Mondrian Grid",
          midcentury: "Mid-Century Modern & Cut-Outs",
          "swiss-poster": "Swiss Graphic & Exhibition Poster",
          "color-field": "Color Field & Minimalism",
          "op-art": "Op-Art & Kinetic Geometry",
        },
      },
      selectionMode: {
        label: "Rotation Cadence",
        options: {
          daily: "Daily Masterpiece (rotates once per day)",
          rotate: "Change on every refresh (anti-repeat deck)",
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
      artworkType: {
        label: "Artwork Type / Medium",
        options: {
          all: "All Artwork Types (Recommended for Modern)",
          paintings: "Paintings (Oil, Watercolor, Canvas)",
          "prints-drawings": "Drawings, Etchings & Woodblock Prints",
          "posters-graphic": "Posters, Graphic Design & Lithographs",
          photography: "Photography",
        },
      },
      epoch: {
        label: "Time Period / Epoch",
        options: {
          all: "All Epochs (Style-Guided)",
          "after-1910": "1910 Onwards (Modern & Contemporary)",
          "1850-1910": "1850 – 1910 (Impressionism & Art Nouveau)",
          "1700-1850": "1700 – 1850 (Neoclassicism & Romanticism)",
          "1500-1700": "1500 – 1700 (Renaissance & Baroque)",
          "before-1500": "Before 1500 (Antiquity & Medieval)",
        },
      },
      artistQuery: {
        label: "Artist Filter (optional)",
        placeholder: "e.g. Kandinsky, Mondrian, Klee, Mucha, Klimt, Hokusai",
        description:
          "Separate multiple artist names with commas. Leave blank for full diversity within style.",
      },
      searchQuery: {
        label: "Subject / Keyword Filter (optional)",
        placeholder: "e.g. bauhaus, geometric, minimalist architecture, ocean",
        description:
          "English keywords yield the richest matches across museums and Openverse.",
      },
      orientationFilter: {
        label: "Orientation Matching (Portrait / Landscape)",
        options: {
          "prefer-matching": "Prefer matching orientation (Portrait / Landscape)",
          "only-matching": "Only allow matching orientation",
          all: "Show all orientations",
        },
      },
      studioBorderFilter: {
        label: "Anti-“Frame-in-a-Frame” Filter Active",
        description:
          "Automatically detects photographed frames against dark museum studio backdrops plus miniatures and skips to clean artworks.",
      },
      highlightsOnly: {
        label: "Prefer Museum Highlights & Masterpieces",
        description:
          "Automatically relaxes if an exact filter combination returns no matches.",
      },
      unsplashAccessKey: {
        label: "Unsplash Access Key (optional, encrypted)",
        placeholder: "Leave blank for keyless CC0 & museum sources",
        description:
          "Free developer key from unsplash.com/developers (50 req/hr). Never logged or written into cache keys.",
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
