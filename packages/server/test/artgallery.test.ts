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
  parseCmaArtwork,
  parseMetObject,
  parseOpenverseItem,
  parsePexelsPhoto,
  parseRijksmuseumLinkedArt,
  parseUnsplashPhoto,
  parseVamRecord,
  type ArtworkRecord,
} from "../src/plugins/artgallery/artClient.js";
import {
  CURATED_GALLERY_CATALOG,
  buildCuratedPool,
  type CuratedCollectionId,
} from "../src/plugins/artgallery/curatedCatalog.js";
import {
  hasDarkMuseumStudioBackdrop,
  isLowVisualQualityArtwork,
} from "../src/plugins/artgallery/imageQuality.js";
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
    expect(deManifest!.groups?.length).toBe(4);
    expect(enManifest!.groups?.length).toBe(4);

    // Ensure every field label, select option, and conditional variant translated cleanly
    for (const f of enManifest!.fields) {
      expect(f.label.length).toBeGreaterThan(2);
      if (f.options) {
        for (const opt of f.options) {
          expect(opt.label.length).toBeGreaterThan(1);
        }
      }
    }

    const deStyleField = deManifest!.fields.find((f) => f.key === "stylePreset")!;
    const enStyleField = enManifest!.fields.find((f) => f.key === "stylePreset")!;
    expect(deStyleField.variants?.map((v) => v.id)).toEqual([
      "curated",
      "photo",
      "openverse",
      "museums",
    ]);
    expect(enStyleField.variants?.map((v) => v.id)).toEqual([
      "curated",
      "photo",
      "openverse",
      "museums",
    ]);
    for (const deVar of deStyleField.variants ?? []) {
      const enVar = enStyleField.variants!.find((v) => v.id === deVar.id)!;
      expect(deVar.label).toBeTruthy();
      expect(enVar.label).toBeTruthy();
      expect(enVar.label).not.toBe(deVar.label);
      const validValues = new Set((deVar.options ?? []).map((o) => o.value));
      for (const target of Object.values(deVar.valueMap ?? {})) {
        expect(validValues.has(target)).toBe(true);
      }
    }

    const parsed = ArtGalleryConfigSchema.parse({});
    expect(parsed.source).toBe("curated");
    expect(parsed.stylePreset).toBe("modern-curated");
    expect(parsed.selectionMode).toBe("rotate");
    expect(parsed.artworkType).toBe("all");
    expect(parsed.highlightsOnly).toBe(true);
    expect(parsed.studioBorderFilter).toBe(true);
    expect(parsed.layoutStyle).toBe("artwork-fullbleed");
    expect(parsed.pexelsApiKey).toBe("");
    expect(parsed.unsplashAccessKey).toBe("");

    // Legacy saved configs (v0.4 / v0.5.0) migrate cleanly without failing schema parse
    const legacyGen = ArtGalleryConfigSchema.parse({
      source: "generative",
      stylePreset: "bauhaus-geometric",
    });
    expect(legacyGen.source).toBe("curated");
    expect(legacyGen.stylePreset).toBe("modern-masters");

    const legacyMix = ArtGalleryConfigSchema.parse({
      source: "modern-mix",
      stylePreset: "art-nouveau",
      layoutStyle: "museum-plaque",
    });
    expect(legacyMix.source).toBe("curated-plus-live");
    expect(legacyMix.stylePreset).toBe("posters-graphic");
    expect(legacyMix.layoutStyle).toBe("museum-plaque");

    // Preserve source-specific presets for Pexels, Unsplash, Openverse & open museums
    expect(
      ArtGalleryConfigSchema.parse({ source: "pexels", stylePreset: "contemporary-photo" })
        .stylePreset
    ).toBe("contemporary-photo");
    expect(
      ArtGalleryConfigSchema.parse({ source: "pexels", stylePreset: "maritime-nature" })
        .stylePreset
    ).toBe("maritime-nature");
    expect(
      ArtGalleryConfigSchema.parse({ source: "pexels", stylePreset: "street-pop" }).stylePreset
    ).toBe("street-pop");
    expect(
      ArtGalleryConfigSchema.parse({ source: "unsplash", stylePreset: "modern-abstract" })
        .stylePreset
    ).toBe("modern-abstract");
    expect(
      ArtGalleryConfigSchema.parse({ source: "openverse", stylePreset: "contemporary-photo" })
        .stylePreset
    ).toBe("contemporary-photo");
    expect(
      ArtGalleryConfigSchema.parse({ source: "museums", stylePreset: "baroque-dutch" })
        .stylePreset
    ).toBe("baroque-dutch");
    expect(
      ArtGalleryConfigSchema.parse({ source: "museums", stylePreset: "all" }).stylePreset
    ).toBe("all");

    const legacyMet = ArtGalleryConfigSchema.parse({
      source: "met",
      stylePreset: "romanticism",
      artworkType: "paintings",
    });
    expect(legacyMet.source).toBe("met");
    expect(legacyMet.stylePreset).toBe("romanticism");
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
      "Pures Kunstwerk (Randlos · Vollflächig · Empfohlen)"
    );
    expect(enOpts.find((o) => o.value === "artwork-fullbleed")?.label).toBe(
      "Pure Artwork (Full-Bleed · Borderless · Recommended)"
    );
  });

  it("parses CMA CC0, Openverse CC0/PDM, and Unsplash records safely and enforces license/resolution rules", () => {
    // 1) Cleveland Museum of Art (CC0 only, rejects ceramics/vases)
    expect(
      parseCmaArtwork({
        id: 99,
        share_license_status: "Copyrighted",
        title: "Non-CC0 Work",
        images: { web: { url: "https://openaccess-cdn.clevelandart.org/x.jpg" } },
      })
    ).toBeNull();

    expect(
      parseCmaArtwork({
        id: 300665,
        share_license_status: "CC0",
        title: "Vase with lid",
        type: "Ceramic",
        images: { web: { url: "https://openaccess-cdn.clevelandart.org/vase.jpg" } },
      })
    ).toBeNull();

    const cma = parseCmaArtwork({
      id: 149112,
      accession_number: "1977.43",
      share_license_status: "CC0",
      title: "Church Street El",
      creation_date: "1920",
      creation_date_earliest: 1920,
      creators: [{ name: "Charles Sheeler", origin: "(American, 1883–1965)" }],
      type: "Painting",
      technique: "oil on canvas",
      department: "American Painting and Sculpture",
      dimensions: { unframed: { width: 0.485, height: 0.41 } },
      wall_description: "Precisionist modernist city view.",
      url: "https://clevelandart.org/art/1977.43",
      images: {
        web: {
          url: "https://openaccess-cdn.clevelandart.org/1977.43/1977.43_web.jpg",
          width: "1069",
          height: "893",
        },
      },
    });
    expect(cma).not.toBeNull();
    expect(cma!.id).toBe("cma-149112");
    expect(cma!.source).toBe("cma");
    expect(cma!.artist).toBe("Charles Sheeler");
    expect(cma!.artistBio).toBe("American, 1883–1965");
    expect(cma!.dimensions).toBe("41 × 49 cm");
    expect(cma!.aspectRatio).toBeCloseTo(1069 / 893, 2);
    expect(cma!.licenseShort).toBe("CC0");

    // 2) Openverse (Rawpixel & StockSnap, CC0/PDM only, artist cleanup & clipart rejection)
    expect(
      parseOpenverseItem({
        id: "clipart-1",
        license: "cc0",
        filetype: "jpg",
        title: "Pink lips clipart, pop art",
        url: "https://images.rawpixel.com/clipart.jpg",
        width: 2000,
        height: 2000,
      })
    ).toBeNull();

    expect(
      parseOpenverseItem({
        id: "non-free-1",
        license: "by-nc",
        filetype: "jpg",
        title: "Modern painting",
        url: "https://example.com/nc.jpg",
        width: 2000,
        height: 2000,
      })
    ).toBeNull();

    expect(
      parseOpenverseItem({
        id: "tiny-1",
        license: "cc0",
        filetype: "jpg",
        title: "Tiny thumb",
        url: "https://cdn.stocksnap.io/t.jpg",
        width: 400,
        height: 300,
      })
    ).toBeNull();

    const ovKandinsky = parseOpenverseItem({
      id: "dd767b84-855b-4958-8b88-a3dae5e76190",
      title: "Wassily Kandinsky 's Blue Mountain",
      creator: null,
      license: "cc0",
      source: "rawpixel",
      filetype: "jpg",
      mature: false,
      width: 2484,
      height: 2685,
      url: "https://images.rawpixel.com/editor_1024/kandinsky.jpg",
      foreign_landing_url: "https://www.rawpixel.com/image/22176830",
      tags: [{ name: "kandinsky" }],
    });
    expect(ovKandinsky).not.toBeNull();
    expect(ovKandinsky!.source).toBe("openverse");
    expect(ovKandinsky!.artist).toBe("Wassily Kandinsky");
    expect(ovKandinsky!.title).toBe("Blue Mountain");
    expect(ovKandinsky!.licenseShort).toBe("CC0");

    // 3) Unsplash parser + attribution URL
    const unsplash = parseUnsplashPhoto({
      id: "abc123",
      description: "minimalist concrete pavilion",
      alt_description: "white geometric building",
      created_at: "2024-05-11T10:00:00Z",
      width: 2400,
      height: 3200,
      urls: { regular: "https://images.unsplash.com/photo-123" },
      links: { html: "https://unsplash.com/photos/abc123" },
      user: { name: "Elena Studio", location: "Berlin" },
    });
    expect(unsplash).not.toBeNull();
    expect(unsplash!.source).toBe("unsplash");
    expect(unsplash!.artist).toBe("Elena Studio");
    expect(unsplash!.museumUrl).toContain("utm_source=openpaper_hub");
  });

  it("renders Unsplash and Pexels setup notices when API key is missing, and parses Pexels records safely", async () => {
    const tmpCache = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-unspl-"));
    cleanupDirs.push(tmpCache);

    const unsplashNotice = await artgalleryPlugin.render({
      instanceId: "art-unspl",
      instanceName: "Unsplash Gallery",
      config: ArtGalleryConfigSchema.parse({ source: "unsplash", unsplashAccessKey: "" }),
      state: {},
      updateState: vi.fn(),
      logicalWidth: 1200,
      logicalHeight: 1600,
      orientation: "portrait",
      device: null,
      mediaDir: tmpCache,
      gphotosCacheDir: tmpCache,
      pluginCacheDir: tmpCache,
      timezone: "Europe/Berlin",
      language: "de",
      htmlRenderer: {} as HtmlRenderer,
    });
    expect(unsplashNotice.kind).toBe("html");
    if (unsplashNotice.kind === "html") {
      expect(unsplashNotice.html).toContain("Unsplash Access Key");
      expect(unsplashNotice.meta?.errorReason).toBe("unsplash-key-missing");
    }

    const pexelsNotice = await artgalleryPlugin.render({
      instanceId: "art-pexels",
      instanceName: "Pexels Gallery",
      config: ArtGalleryConfigSchema.parse({ source: "pexels", pexelsApiKey: "" }),
      state: {},
      updateState: vi.fn(),
      logicalWidth: 1200,
      logicalHeight: 1600,
      orientation: "portrait",
      device: null,
      mediaDir: tmpCache,
      gphotosCacheDir: tmpCache,
      pluginCacheDir: tmpCache,
      timezone: "Europe/Berlin",
      language: "en",
      htmlRenderer: {} as HtmlRenderer,
    });
    expect(pexelsNotice.kind).toBe("html");
    if (pexelsNotice.kind === "html") {
      expect(pexelsNotice.html).toContain("Pexels API Key");
      expect(pexelsNotice.meta?.errorReason).toBe("pexels-key-missing");
    }

    const pexels = parsePexelsPhoto({
      id: 3573951,
      width: 3000,
      height: 4000,
      url: "https://www.pexels.com/photo/concrete-arch-3573951/",
      photographer: "Lukas Meyer",
      alt: "minimalist white concrete arch",
      src: {
        large2x: "https://images.pexels.com/photos/3573951/pexels-photo-3573951.jpeg?w=1200",
        large: "https://images.pexels.com/photos/3573951/pexels-photo-3573951.jpeg?w=940",
      },
    });
    expect(pexels).not.toBeNull();
    expect(pexels!.source).toBe("pexels");
    expect(pexels!.artist).toBe("Lukas Meyer");
    expect(pexels!.title).toBe("Minimalist white concrete arch");
    expect(pexels!.aspectRatio).toBe(0.75);
  });

  it("maintains valid curated catalog across all 6 collections and supports lazy Wikipedia resolution without synthetic fallback", async () => {
    const collections: CuratedCollectionId[] = [
      "modern-masters",
      "posters-graphic",
      "contemporary-modern",
      "japanese-prints",
      "botanical-minimal",
      "impressionism-classics",
    ];
    expect(CURATED_GALLERY_CATALOG.length).toBeGreaterThanOrEqual(55);

    const seenIds = new Set<string>();
    for (const item of CURATED_GALLERY_CATALOG) {
      expect(seenIds.has(item.id)).toBe(false);
      seenIds.add(item.id);
      const sources = [item.directImageUrl, item.commonsFile, item.wikiSlug].filter(Boolean);
      expect(sources.length).toBe(1);
      expect(item.licenseShort.length).toBeGreaterThan(0);
      expect(item.museumUrl).toMatch(/^https?:\/\//);
    }

    for (const col of collections) {
      const pool = buildCuratedPool(col, "de");
      expect(pool.length).toBeGreaterThanOrEqual(8);
      expect(pool.some((a) => matchesOrientation(a.aspectRatio, "portrait"))).toBe(true);
    }
    expect(
      CURATED_GALLERY_CATALOG.some((e) => matchesOrientation(e.aspectRatio, "landscape"))
    ).toBe(true);

    // Test Pexels API fetch isolation + API key secrecy in cache/meta
    const tmpCache = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-curated-"));
    cleanupDirs.push(tmpCache);

    const samplePng = await sharp({
      create: { width: 300, height: 400, channels: 3, background: { r: 40, g: 90, b: 220 } },
    })
      .png()
      .toBuffer();

    const secretToken = "SECRET_PEXELS_KEY_DO_NOT_LEAK_9911";
    const fetchedUrls: string[] = [];
    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      fetchedUrls.push(url);

      if (url.startsWith("https://api.pexels.com/v1/search")) {
        return new Response(
          JSON.stringify({
            photos: [
              {
                id: 99123,
                width: 2400,
                height: 3200,
                url: "https://www.pexels.com/photo/bauhaus-staircase-99123/",
                photographer: "Nora Becker",
                alt: "bauhaus geometric staircase",
                src: { large2x: "https://mock.pexels/stair.png" },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url === "https://mock.pexels/stair.png") {
        return new Response(samplePng, { status: 200, headers: { "Content-Type": "image/png" } });
      }

      if (url.includes("/api/rest_v1/page/summary/")) {
        return new Response(
          JSON.stringify({
            originalimage: { source: "https://mock.wiki/art.png", width: 1200, height: 1500 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url === "https://mock.wiki/art.png") {
        return new Response(samplePng, { status: 200, headers: { "Content-Type": "image/png" } });
      }

      return new Response("Not Found", { status: 404 });
    });

    vi.stubGlobal("fetch", mockFetch);

    const pexelsRender = await artgalleryPlugin.render({
      instanceId: "art-pexels-live",
      instanceName: "Pexels Live",
      config: ArtGalleryConfigSchema.parse({
        source: "pexels",
        stylePreset: "contemporary-modern",
        pexelsApiKey: secretToken,
        layoutStyle: "artwork-fullbleed",
      }),
      state: {},
      updateState: vi.fn(),
      logicalWidth: 1200,
      logicalHeight: 1600,
      orientation: "portrait",
      device: null,
      mediaDir: tmpCache,
      gphotosCacheDir: tmpCache,
      pluginCacheDir: tmpCache,
      timezone: "Europe/Berlin",
      language: "de",
      htmlRenderer: {} as HtmlRenderer,
    });

    expect(pexelsRender.kind).toBe("html");
    expect(JSON.stringify(pexelsRender.meta)).not.toContain(secretToken);
    for (const f of fs.readdirSync(tmpCache)) {
      const content = fs.readFileSync(path.join(tmpCache, f), "utf8");
      expect(f).not.toContain(secretToken);
      expect(content).not.toContain(secretToken);
    }

    // Curated impressionism entry resolves lazily via Wikipedia REST summary
    const curatedWiki = await artgalleryPlugin.render({
      instanceId: "art-curated-wiki",
      instanceName: "Curated Classics",
      config: ArtGalleryConfigSchema.parse({
        source: "curated",
        stylePreset: "impressionism-classics",
        artistQuery: "Edvard Munch",
        layoutStyle: "artwork-fullbleed",
      }),
      state: {},
      updateState: vi.fn(),
      logicalWidth: 1200,
      logicalHeight: 1600,
      orientation: "portrait",
      device: null,
      mediaDir: tmpCache,
      gphotosCacheDir: tmpCache,
      pluginCacheDir: tmpCache,
      timezone: "Europe/Berlin",
      language: "de",
      htmlRenderer: {} as HtmlRenderer,
    });
    expect(curatedWiki.kind).toBe("html");
    if (curatedWiki.kind === "html") {
      expect(curatedWiki.meta?.source).toBe("curated");
      expect(curatedWiki.meta?.artist).toBe("Edvard Munch");
    }
    expect(fetchedUrls.some((u) => u.includes("/api/rest_v1/page/summary/The_Scream"))).toBe(true);
  });

  it("sends at most 1 Openverse query per render with page_size <= 20 and never swaps in fake graphics on empty results", async () => {
    const tmpCache = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-ov-rate-"));
    cleanupDirs.push(tmpCache);

    const openverseSearchUrls: string[] = [];
    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith("https://api.openverse.org/v1/images")) {
        openverseSearchUrls.push(url);
        return new Response(JSON.stringify({ result_count: 0, results: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    vi.stubGlobal("fetch", mockFetch);

    const res = await artgalleryPlugin.render({
      instanceId: "art-ov-only",
      instanceName: "Openverse Only",
      config: ArtGalleryConfigSchema.parse({
        source: "openverse",
        stylePreset: "modern-curated",
        selectionMode: "rotate",
      }),
      state: { rotationCounter: 1 },
      updateState: vi.fn(),
      logicalWidth: 1200,
      logicalHeight: 1600,
      orientation: "portrait",
      device: null,
      mediaDir: tmpCache,
      gphotosCacheDir: tmpCache,
      pluginCacheDir: tmpCache,
      timezone: "Europe/Berlin",
      language: "de",
      htmlRenderer: {} as HtmlRenderer,
    });

    expect(openverseSearchUrls.length).toBe(1);
    const parsedUrl = new URL(openverseSearchUrls[0]!);
    const pageSize = Number(parsedUrl.searchParams.get("page_size"));
    expect(pageSize).toBe(18);
    expect(pageSize).toBeLessThanOrEqual(20);

    // Must return error card cleanly when Openverse has 0 results instead of generating fake art
    expect(res.kind).toBe("html");
    if (res.kind === "html") {
      expect(res.meta?.error).toBe(true);
      expect(res.meta?.errorReason).toBe("no-candidates:openverse");
      expect(res.html).not.toContain("OpenPaper Generative Studio");
    }
  });

  it("filters dark museum studio 'frame-in-a-frame' photos and falls through to clean artwork", async () => {
    // Metadata gate rejects decorative objects/miniatures without breaking legitimate titles like Nocturnes
    expect(isLowVisualQualityArtwork({ title: "Portrait Miniature in Gold Frame", medium: "Ivory" })).toBe(true);
    expect(isLowVisualQualityArtwork({ title: "Nocturne in Blue and Gold", medium: "Oil on canvas" })).toBe(false);

    // Create a synthetic framed portrait floating inside a dark studio border
    const brightCenter = await sharp({
      create: { width: 120, height: 180, channels: 3, background: { r: 215, g: 185, b: 120 } },
    })
      .jpeg()
      .toBuffer();

    const darkStudioFramed = await sharp({
      create: { width: 240, height: 320, channels: 3, background: { r: 18, g: 18, b: 22 } },
    })
      .composite([{ input: brightCenter, left: 60, top: 70 }])
      .png()
      .toBuffer();

    // Clean full-canvas vivid modern painting
    const cleanModernArt = await sharp({
      create: { width: 240, height: 320, channels: 3, background: { r: 220, g: 60, b: 40 } },
    })
      .composite([
        {
          input: await sharp({
            create: { width: 120, height: 160, channels: 3, background: { r: 25, g: 70, b: 210 } },
          })
            .png()
            .toBuffer(),
          left: 0,
          top: 0,
        },
      ])
      .png()
      .toBuffer();

    expect(await hasDarkMuseumStudioBackdrop(darkStudioFramed)).toBe(true);
    expect(await hasDarkMuseumStudioBackdrop(cleanModernArt)).toBe(false);

    // Verify plugin.render() automatically skips candidate #1 (dark studio backdrop) -> picks #2
    const tmpCache = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-border-"));
    cleanupDirs.push(tmpCache);

    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("/api/artworks/")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 101,
                share_license_status: "CC0",
                title: "Framed Dark Portrait Study",
                type: "Painting",
                creation_date: "1915",
                creators: [{ name: "Atelier One" }],
                images: { web: { url: "https://mock.cma/framed.png", width: "600", height: "800" } },
              },
              {
                id: 102,
                share_license_status: "CC0",
                title: "Vivid Geometric Study",
                type: "Painting",
                creation_date: "1924",
                creators: [{ name: "Modern Master" }],
                images: { web: { url: "https://mock.cma/clean.png", width: "600", height: "800" } },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "https://mock.cma/framed.png") {
        return new Response(darkStudioFramed, { status: 200, headers: { "Content-Type": "image/png" } });
      }
      if (url === "https://mock.cma/clean.png") {
        return new Response(cleanModernArt, { status: 200, headers: { "Content-Type": "image/png" } });
      }
      return new Response("Not Found", { status: 404 });
    });

    vi.stubGlobal("fetch", mockFetch);

    const res = await artgalleryPlugin.render({
      instanceId: "art-filter-test",
      instanceName: "CMA Test",
      config: ArtGalleryConfigSchema.parse({
        source: "cma",
        stylePreset: "modern-curated",
        studioBorderFilter: true,
        selectionMode: "rotate",
        layoutStyle: "museum-plaque",
      }),
      state: {},
      updateState: vi.fn(),
      logicalWidth: 1200,
      logicalHeight: 1600,
      orientation: "portrait",
      device: null,
      mediaDir: tmpCache,
      gphotosCacheDir: tmpCache,
      pluginCacheDir: tmpCache,
      timezone: "Europe/Berlin",
      language: "de",
      htmlRenderer: {} as HtmlRenderer,
    });

    expect(res.kind).toBe("html");
    if (res.kind === "html") {
      // Depending on shuffle seed either clean artwork was picked directly or dark framed was skipped -> either way ONLY clean artwork renders
      expect(res.meta?.artworkId).toBe("cma-102");
      expect(res.html).toContain("Vivid Geometric Study");
    }
  });
});
