import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildMetSearchUrl,
  fetchArtworkForConfig,
  filterAndSelectArtwork,
  matchesOrientation,
  parseArtistList,
  parseMetObject,
  parseRijksmuseumLinkedArt,
  parseVamRecord,
  type ArtworkRecord,
} from "../src/plugins/artgallery/artClient.js";
import { artgalleryPlugin, ArtGalleryConfigSchema } from "../src/plugins/artgallery/index.js";
import { PluginRegistry } from "../src/plugins/registry.js";
import { HtmlRenderer } from "../src/imaging/htmlRenderer.js";

const cleanupDirs: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of cleanupDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("Fine Art Gallery plugin (CC0 museums)", () => {
  it("registers manifest with valid defaults and complete DE/EN localization", () => {
    const registry = new PluginRegistry();
    const deManifest = registry.listManifests("de").find((m) => m.id === "artgallery");
    const enManifest = registry.listManifests("en").find((m) => m.id === "artgallery");

    expect(deManifest).toBeDefined();
    expect(enManifest).toBeDefined();
    expect(deManifest!.name).toContain("Kunstgalerie");
    expect(enManifest!.name).toContain("Fine Art Gallery");
    expect(deManifest!.fields.length).toBe(13);
    expect(enManifest!.fields.length).toBe(13);

    // Ensure every field label and select option translated cleanly
    for (const f of enManifest!.fields) {
      expect(f.label.length).toBeGreaterThan(2);
      if (f.options) {
        for (const opt of f.options) {
          expect(opt.label.length).toBeGreaterThan(1);
        }
      }
    }

    const parsed = ArtGalleryConfigSchema.parse({});
    expect(parsed.source).toBe("all");
    expect(parsed.stylePreset).toBe("all");
    expect(parsed.artworkType).toBe("paintings");
    expect(parsed.highlightsOnly).toBe(true);
    expect(parsed.layoutStyle).toBe("museum-plaque");
  });

  it("uses Met /public/collection/v1.1/search (never deprecated v1/search) and filters Met objects safely", () => {
    const url = buildMetSearchUrl({
      q: "Monet",
      departmentId: 11,
      medium: "Paintings",
      dateBegin: 1850,
      dateEnd: 1910,
      isHighlight: true,
      artistOrCulture: true,
      limit: 35,
    });
    expect(url).toContain("/public/collection/v1.1/search?");
    expect(url).not.toContain("/v1/search?");
    expect(url).toContain("hasImages=true");
    expect(url).toContain("isHighlight=true");
    expect(url).toContain("artistOrCulture=true");
    expect(url).toContain("dateBegin=1850");
    expect(url).toContain("dateEnd=1910");

    // Reject non-public-domain works
    expect(
      parseMetObject({
        objectID: 437133,
        isPublicDomain: false,
        title: "Protected Work",
        primaryImageSmall: "https://images.metmuseum.org/x.jpg",
      })
    ).toBeNull();

    const parsed = parseMetObject({
      objectID: 436535,
      isPublicDomain: true,
      isHighlight: true,
      title: "Wheat Field with Cypresses",
      artistDisplayName: "Vincent van Gogh",
      artistDisplayBio: "Dutch, 1853–1890",
      objectDate: "1889",
      objectBeginDate: 1889,
      medium: "Oil on canvas",
      department: "European Paintings",
      dimensions: "28 7/8 x 36 3/4 in.",
      accessionNumber: "1993.132",
      primaryImageSmall: "https://images.metmuseum.org/CRDImages/ep/web-large/DP-42549-001.jpg",
      objectURL: "https://www.metmuseum.org/art/collection/search/436535",
      measurements: [{ elementMeasurements: { Height: 73.2, Width: 93.4 } }],
      tags: [{ term: "Landscapes" }, { term: "Cypresses" }],
    });

    expect(parsed).not.toBeNull();
    expect(parsed!.id).toBe("met-436535");
    expect(parsed!.artist).toBe("Vincent van Gogh");
    expect(parsed!.aspectRatio).toBeCloseTo(93.4 / 73.2, 2);
    expect(parsed!.tags).toEqual(["Landscapes", "Cypresses"]);
    expect(parsed!.licenseShort).toBe("CC0");
    expect(parsed!.licenseLabel).toBe("CC0 1.0 Public Domain");
  });

  it("parses Rijksmuseum single-hop Linked Art JSON cleanly and downsizes /full/max/ IIIF URLs", () => {
    const rijks = parseRijksmuseumLinkedArt("https://id.rijksmuseum.nl/200108369", {
      identified_by: [
        {
          type: "Name",
          content: "Het melkmeisje",
          language: [{ id: "http://vocab.getty.edu/aat/300388256" }],
        },
        {
          type: "Name",
          content: "The Milkmaid",
          language: [{ id: "http://vocab.getty.edu/aat/300388277" }],
        },
        { type: "Identifier", content: "SK-A-2344" },
      ],
      produced_by: {
        referred_to_by: [
          {
            classified_as: [{ id: "http://vocab.getty.edu/aat/300435416" }],
            content: "Johannes Vermeer",
            language: [{ id: "http://vocab.getty.edu/aat/300388277" }],
          },
        ],
        timespan: {
          begin_of_the_begin: "1660-01-01T00:00:00Z",
          identified_by: [
            {
              type: "Name",
              content: "c. 1660",
              language: [{ id: "http://vocab.getty.edu/aat/300388277" }],
            },
          ],
        },
      },
      referred_to_by: [
        {
          classified_as: [{ id: "http://vocab.getty.edu/aat/300435429" }],
          content: "oil on canvas",
          language: [{ id: "http://vocab.getty.edu/aat/300388277" }],
        },
        {
          classified_as: [{ id: "http://vocab.getty.edu/aat/300404670" }],
          content: "A maidservant pours milk into an earthenware bowl in quiet morning light.",
          language: [{ id: "http://vocab.getty.edu/aat/300388277" }],
        },
      ],
      dimension: [
        {
          value: "45.5",
          classified_as: [
            {
              equivalent: [{ id: "http://vocab.getty.edu/aat/300055644" }],
            },
          ],
        },
        {
          value: "41",
          classified_as: [
            {
              equivalent: [{ id: "http://vocab.getty.edu/aat/300055647" }],
            },
          ],
        },
      ],
      subject_of: [
        {
          digitally_carried_by: [
            {
              access_point: [{ id: "https://iiif.micr.io/QkOGy/full/max/0/default.jpg" }],
            },
          ],
        },
        {
          digitally_carried_by: [
            {
              access_point: [{ id: "https://www.rijksmuseum.nl/nl/collectie/object/SK-A-2344" }],
            },
          ],
        },
      ],
    });

    expect(rijks).not.toBeNull();
    expect(rijks!.title).toBe("The Milkmaid");
    expect(rijks!.artist).toBe("Johannes Vermeer");
    expect(rijks!.year).toBe(1660);
    expect(rijks!.dateDisplay).toBe("c. 1660");
    expect(rijks!.medium).toBe("oil on canvas");
    expect(rijks!.aspectRatio).toBeCloseTo(41 / 45.5, 2);
    expect(rijks!.imageUrl).toBe("https://iiif.micr.io/QkOGy/full/1400,/0/default.jpg");
    expect(rijks!.catalogNumber).toBe("SK-A-2344");
    expect(rijks!.licenseShort).toBe("CC0");
    expect(rijks!.licenseLabel).toBe("CC0 1.0 Public Domain");
  });

  it("parses V&A v2 search + detail JSON, preserves non-CC0 museum copyright, and strips HTML tags", () => {
    const vam = parseVamRecord(
      {
        systemNumber: "O132458",
        _primaryTitle: "Capriccio: Ruined Bridge with Figures",
        _primaryMaker: { name: "Canaletto" },
        _primaryDate: "1745-1746",
        objectType: "Oil painting",
        _primaryImageId: "2006AG6290",
      },
      {
        meta: {
          images: {
            _images_meta: [{ copyright: "© Victoria and Albert Museum, London" }],
          },
        },
        record: {
          materialsAndTechniques: "Oil on canvas",
          styles: [{ text: "Venetian School" }],
          summaryDescription: "<p>Canaletto painted this <b>Venetian</b> capriccio scene.</p>",
        },
      },
      { width: 1791, height: 2500 }
    );

    expect(vam).not.toBeNull();
    expect(vam!.id).toBe("vam-O132458");
    expect(vam!.description).toBe("Canaletto painted this Venetian capriccio scene.");
    expect(vam!.aspectRatio).toBeCloseTo(1791 / 2500, 2);
    expect(vam!.imageUrl).toBe(
      "https://framemark.vam.ac.uk/collections/2006AG6290/full/!1400,1400/0/default.jpg"
    );
    expect(vam!.licenseLabel).toContain("© Victoria and Albert Museum, London");
    expect(vam!.licenseLabel).not.toContain("CC0");
    expect(vam!.licenseShort).not.toContain("CC0");
  });

  it("matches orientation and supports daily determinism plus anti-repeat rotation deck", () => {
    expect(matchesOrientation(0.75, "portrait")).toBe(true);
    expect(matchesOrientation(0.75, "landscape")).toBe(false);
    expect(matchesOrientation(1.45, "landscape")).toBe(true);
    expect(matchesOrientation(1.0, "portrait")).toBe(true);
    expect(matchesOrientation(1.0, "landscape")).toBe(true);

    const pool: ArtworkRecord[] = [
      {
        id: "art-portrait-1",
        source: "rijksmuseum",
        museumName: "Rijksmuseum",
        museumShort: "Rijksmuseum",
        title: "Milkmaid",
        artist: "Johannes Vermeer",
        dateDisplay: "1660",
        year: 1660,
        imageUrl: "https://example.com/1.jpg",
        museumUrl: "https://example.com/1",
        aspectRatio: 0.85,
        licenseLabel: "CC0 1.0 Public Domain",
        licenseShort: "CC0",
      },
      {
        id: "art-landscape-1",
        source: "met",
        museumName: "The Met",
        museumShort: "The Met",
        title: "Wheat Field",
        artist: "Vincent van Gogh",
        dateDisplay: "1889",
        year: 1889,
        imageUrl: "https://example.com/2.jpg",
        museumUrl: "https://example.com/2",
        aspectRatio: 1.35,
        licenseLabel: "CC0 1.0 Public Domain",
        licenseShort: "CC0",
      },
    ];

    const portraitPick = filterAndSelectArtwork(pool, {
      orientation: "portrait",
      orientationFilter: "only-matching",
      selectionMode: "daily",
      epoch: "all",
      artistQuery: "",
      recentIds: [],
      now: new Date("2026-12-16T10:00:00Z"),
      timezone: "Europe/Berlin",
      seedSuffix: "test",
    });
    expect(portraitPick.artwork?.id).toBe("art-portrait-1");

    // Rotate anti-repeat deck finishes without immediate repeat
    const r1 = filterAndSelectArtwork(pool, {
      orientation: "landscape",
      orientationFilter: "all",
      selectionMode: "rotate",
      epoch: "all",
      artistQuery: "",
      recentIds: ["art-portrait-1"],
      now: new Date(),
      timezone: "Europe/Berlin",
      seedSuffix: "rot",
    });
    expect(r1.artwork?.id).toBe("art-landscape-1");
    expect(r1.nextRecentIds).toEqual(["art-portrait-1", "art-landscape-1"]);

    // Exhausted deck avoids repeating last item immediately
    const r2 = filterAndSelectArtwork(pool, {
      orientation: "landscape",
      orientationFilter: "all",
      selectionMode: "rotate",
      epoch: "all",
      artistQuery: "",
      recentIds: ["art-portrait-1", "art-landscape-1"],
      now: new Date(),
      timezone: "Europe/Berlin",
      seedSuffix: "rot",
    });
    expect(r2.artwork?.id).toBe("art-portrait-1");
    expect(parseArtistList("Monet, Van Gogh; Hokusai")).toEqual([
      "Monet",
      "Van Gogh",
      "Hokusai",
    ]);
  });

  it("relaxes narrow highlightsOnly filter and renders all 3 gallery layouts cleanly", async () => {
    const tmpCache = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-art-test-"));
    cleanupDirs.push(tmpCache);

    const samplePng = await sharp({
      create: { width: 320, height: 240, channels: 3, background: { r: 220, g: 165, b: 85 } },
    })
      .png()
      .toBuffer();

    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

      if (url.includes("/public/collection/v1.1/search")) {
        // Reject strict highlightsOnly query so relaxation kicks in
        if (url.includes("isHighlight=true")) {
          return new Response(JSON.stringify({ total: 0, objectIDs: null }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ total: 1, objectIDs: [436535] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.includes("/public/collection/v1/objects/436535")) {
        return new Response(
          JSON.stringify({
            objectID: 436535,
            isPublicDomain: true,
            title: "Wheat Field with Cypresses",
            artistDisplayName: "Vincent van Gogh",
            artistDisplayBio: "Dutch, 1853–1890",
            objectDate: "1889",
            objectBeginDate: 1889,
            medium: "Oil on canvas",
            department: "European Paintings",
            dimensions: "73.2 × 93.4 cm",
            accessionNumber: "1993.132",
            primaryImageSmall: "https://mock.museum/van-gogh.png",
            objectURL: "https://www.metmuseum.org/art/collection/search/436535",
            measurements: [{ elementMeasurements: { Height: 73.2, Width: 93.4 } }],
            tags: [{ term: "Landscapes" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url === "https://mock.museum/van-gogh.png") {
        return new Response(samplePng, {
          status: 200,
          headers: { "Content-Type": "image/png" },
        });
      }

      return new Response("Not Found", { status: 404 });
    });

    vi.stubGlobal("fetch", mockFetch);

    // Direct test of relaxation note via client
    const clientRes = await fetchArtworkForConfig(
      {
        source: "met",
        stylePreset: "romanticism",
        artworkType: "paintings",
        epoch: "1850-1910",
        artistQuery: "Van Gogh",
        searchQuery: "",
        highlightsOnly: true,
        orientationFilter: "all",
        selectionMode: "daily",
      },
      {
        pluginCacheDir: tmpCache,
        orientation: "landscape",
        timezone: "Europe/Berlin",
        recentIds: [],
      }
    );
    expect(clientRes.artwork?.artist).toBe("Vincent van Gogh");
    expect(clientRes.relaxedNote).toBe("highlights-relaxed");

    // Full plugin rendering across all 3 layouts + Portrait/Landscape + DE/EN
    const dummyRenderer = {} as HtmlRenderer;
    const layouts = ["museum-plaque", "gallery-full", "catalog-card"] as const;
    for (const layoutStyle of layouts) {
      const portrait = layoutStyle !== "gallery-full";
      const renderRes = await artgalleryPlugin.render({
        instanceId: "art-1",
        instanceName: "Kunstgalerie",
        config: ArtGalleryConfigSchema.parse({
          source: "met",
          artistQuery: "Van Gogh",
          highlightsOnly: false,
          layoutStyle,
          showQrCode: true,
        }),
        state: {},
        updateState: vi.fn(),
        logicalWidth: portrait ? 1200 : 800,
        logicalHeight: portrait ? 1600 : 480,
        orientation: portrait ? "portrait" : "landscape",
        device: null,
        mediaDir: tmpCache,
        gphotosCacheDir: tmpCache,
        pluginCacheDir: tmpCache,
        timezone: "Europe/Berlin",
        language: layoutStyle === "catalog-card" ? "en" : "de",
        htmlRenderer: dummyRenderer,
      });

      expect(renderRes.kind).toBe("html");
      if (renderRes.kind === "html") {
        expect(renderRes.html).toContain("Wheat Field with Cypresses");
        expect(renderRes.html).toContain("Vincent van Gogh");
        expect(renderRes.html).toContain("data:image/jpeg;base64,");
        expect(renderRes.meta?.source).toBe("met");
      }
    }

    // Borderless full-bleed mode fills the entire display edge-to-edge without plaques or borders
    for (const dims of [
      { w: 1200, h: 1600, orientation: "portrait" as const },
      { w: 800, h: 480, orientation: "landscape" as const },
    ]) {
      const fbRes = await artgalleryPlugin.render({
        instanceId: "art-fb",
        instanceName: "Kunstgalerie Randlos",
        config: ArtGalleryConfigSchema.parse({
          source: "met",
          artistQuery: "Van Gogh",
          highlightsOnly: false,
          layoutStyle: "artwork-fullbleed",
          showQrCode: true,
        }),
        state: {},
        updateState: vi.fn(),
        logicalWidth: dims.w,
        logicalHeight: dims.h,
        orientation: dims.orientation,
        device: null,
        mediaDir: tmpCache,
        gphotosCacheDir: tmpCache,
        pluginCacheDir: tmpCache,
        timezone: "Europe/Berlin",
        language: "de",
        htmlRenderer: dummyRenderer,
      });

      expect(fbRes.kind).toBe("html");
      if (fbRes.kind === "html") {
        expect(fbRes.html).toContain('class="fullbleed-artwork"');
        expect(fbRes.html).toContain("object-fit: cover");
        expect(fbRes.html).toContain("data:image/jpeg;base64,");
        expect(fbRes.html).not.toContain("<footer");
        expect(fbRes.html).not.toContain("<svg");
        expect(fbRes.html).not.toContain("plaque");
        expect(fbRes.meta?.layoutStyle).toBe("artwork-fullbleed");
      }
    }

    const registry = new PluginRegistry();
    const deOpts =
      registry
        .listManifests("de")
        .find((m) => m.id === "artgallery")
        ?.fields.find((f) => f.key === "layoutStyle")?.options ?? [];
    const enOpts =
      registry
        .listManifests("en")
        .find((m) => m.id === "artgallery")
        ?.fields.find((f) => f.key === "layoutStyle")?.options ?? [];
    expect(deOpts.find((o) => o.value === "artwork-fullbleed")?.label).toBe(
      "Pures Kunstwerk (Randlos · Vollflächig)"
    );
    expect(enOpts.find((o) => o.value === "artwork-fullbleed")?.label).toBe(
      "Pure Artwork (Full-Bleed · Borderless)"
    );
  });
});
