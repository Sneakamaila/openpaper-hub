import type { AppLanguage } from "@openpaper/shared";
import { cachedPluginData, fetchJsonWithTimeout } from "../utils/httpCache.js";
import {
  buildCuratedPool,
  type CuratedCollectionId,
} from "./curatedCatalog.js";
import { isLowVisualQualityArtwork } from "./imageQuality.js";

export type ArtSource =
  | "curated"
  | "curated-plus-live"
  | "openverse"
  | "pexels"
  | "unsplash"
  | "museums"
  | "cma"
  | "met"
  | "rijksmuseum"
  | "vam"
  | "all";

export type ArtStylePreset =
  | "modern-curated"
  | "modern-masters"
  | "posters-graphic"
  | "contemporary-modern"
  | "japanese-prints"
  | "botanical-minimal"
  | "impressionism-classics"
  // Legacy presets preserved for backwards compatibility with saved configs
  | "bauhaus-geometric"
  | "modern-abstract"
  | "midcentury-minimal"
  | "contemporary-photo"
  | "street-pop"
  | "posters-artdeco"
  | "art-nouveau"
  | "ukiyo-e"
  | "still-life-botanical"
  | "maritime-nature"
  | "impressionism"
  | "romanticism"
  | "baroque-dutch"
  | "renaissance"
  | "portraits"
  | "classical-ancient"
  | "all";

export type ArtworkType =
  | "paintings"
  | "prints-drawings"
  | "posters-graphic"
  | "photography"
  | "all";

export type ArtEpoch =
  | "all"
  | "before-1500"
  | "1500-1700"
  | "1700-1850"
  | "1850-1910"
  | "after-1910";

export type ArtOrientationFilter = "prefer-matching" | "only-matching" | "all";
export type ArtSelectionMode = "daily" | "rotate";
export type ArtLayoutStyle =
  | "museum-plaque"
  | "gallery-full"
  | "catalog-card"
  | "artwork-fullbleed";
export type ArtFrameFit = "contain" | "cover";

export interface ArtworkRecord {
  id: string;
  source:
    | "curated"
    | "openverse"
    | "pexels"
    | "unsplash"
    | "cma"
    | "met"
    | "rijksmuseum"
    | "vam";
  museumName: string;
  museumShort: string;
  title: string;
  artist: string;
  artistBio?: string;
  dateDisplay: string;
  year?: number;
  medium?: string;
  styleOrDept?: string;
  dimensions?: string;
  description?: string;
  catalogNumber?: string;
  imageUrl: string;
  wikiSlug?: string;
  museumUrl: string;
  aspectRatio?: number;
  isHighlight?: boolean;
  tags?: string[];
  licenseLabel: string;
  licenseShort: string;
}

export interface ArtGalleryQueryConfig {
  source: ArtSource;
  stylePreset: ArtStylePreset;
  artworkType: ArtworkType;
  epoch: ArtEpoch;
  artistQuery: string;
  searchQuery: string;
  highlightsOnly: boolean;
  orientationFilter: ArtOrientationFilter;
  studioBorderFilter?: boolean;
  selectionMode: ArtSelectionMode;
  pexelsApiKey?: string;
  unsplashAccessKey?: string;
}

export interface FetchArtworkResult {
  artwork: ArtworkRecord | null;
  fallbackCandidates: ArtworkRecord[];
  candidateCount: number;
  nextRecentIds: string[];
  relaxedNote?: string;
  errorReason?: string;
}

export type JsonFetcher = <T>(
  url: string,
  timeoutMs?: number,
  headers?: Record<string, string>
) => Promise<T>;

export const EPOCH_RANGES: Record<Exclude<ArtEpoch, "all">, { from: number; to: number }> = {
  "before-1500": { from: -3000, to: 1500 },
  "1500-1700": { from: 1500, to: 1700 },
  "1700-1850": { from: 1700, to: 1850 },
  "1850-1910": { from: 1850, to: 1910 },
  "after-1910": { from: 1910, to: 2030 },
};

const VALID_SOURCES = new Set<ArtSource>([
  "curated",
  "curated-plus-live",
  "openverse",
  "pexels",
  "unsplash",
  "museums",
  "cma",
  "met",
  "rijksmuseum",
  "vam",
  "all",
]);

export function normalizeArtSource(raw: unknown): ArtSource {
  if (typeof raw !== "string") return "curated";
  if (raw === "generative") return "curated";
  if (raw === "modern-mix" || raw === "all") return "curated-plus-live";
  return VALID_SOURCES.has(raw as ArtSource) ? (raw as ArtSource) : "curated";
}

export function resolveCuratedCollection(
  preset: ArtStylePreset
): CuratedCollectionId | "modern-curated" {
  switch (preset) {
    case "modern-masters":
    case "bauhaus-geometric":
    case "modern-abstract":
      return "modern-masters";
    case "posters-graphic":
    case "street-pop":
    case "posters-artdeco":
    case "art-nouveau":
      return "posters-graphic";
    case "contemporary-modern":
    case "midcentury-minimal":
    case "contemporary-photo":
      return "contemporary-modern";
    case "japanese-prints":
    case "ukiyo-e":
      return "japanese-prints";
    case "botanical-minimal":
    case "still-life-botanical":
      return "botanical-minimal";
    case "impressionism-classics":
    case "impressionism":
    case "romanticism":
    case "maritime-nature":
    case "baroque-dutch":
    case "renaissance":
    case "portraits":
    case "classical-ancient":
      return "impressionism-classics";
    case "modern-curated":
    case "all":
    default:
      return "modern-curated";
  }
}

interface StyleProfile {
  metQuery: string;
  metDepartmentId?: number;
  metDefaultMedium?: string;
  metDateRange?: { from: number; to: number };
  rijksType?: string;
  rijksDescription?: string;
  rijksCreators?: string[];
  vamQuery?: string;
  vamObjectType?: string;
  vamCategoryId?: string;
  vamYearRange?: { from: number; to: number };
  cmaQueries: string[];
  cmaType?: string;
  cmaAfterYear?: number;
  openverseQueries: string[];
  photoQuery: string;
}

export const STYLE_PROFILES: Record<ArtStylePreset, StyleProfile> = {
  "modern-curated": {
    metQuery: "Kandinsky OR Mondrian OR abstract OR modernist",
    metDateRange: { from: 1895, to: 1965 },
    rijksType: "painting",
    rijksDescription: "abstract",
    vamQuery: "modernist",
    vamYearRange: { from: 1900, to: 1995 },
    cmaQueries: ["modern", "abstract"],
    cmaType: "Painting",
    cmaAfterYear: 1895,
    openverseQueries: [
      "abstract painting modern art",
      "modern poster",
      "minimalist architecture",
    ],
    photoQuery: "minimalist architecture colorful abstract art",
  },
  "modern-masters": {
    metQuery: "Kandinsky OR Mondrian OR cubism OR expressionism",
    metDateRange: { from: 1900, to: 1965 },
    rijksType: "painting",
    rijksDescription: "abstract",
    vamQuery: "modernist",
    vamYearRange: { from: 1900, to: 1975 },
    cmaQueries: ["abstract", "modern"],
    cmaType: "Painting",
    cmaAfterYear: 1895,
    openverseQueries: ["kandinsky", "abstract painting modern art", "bauhaus poster"],
    photoQuery: "modern abstract painting vibrant geometry",
  },
  "posters-graphic": {
    metQuery: "Art Deco OR poster OR exhibition",
    metDateRange: { from: 1890, to: 1975 },
    rijksType: "print",
    rijksDescription: "poster",
    vamQuery: "poster",
    vamObjectType: "Poster",
    vamYearRange: { from: 1890, to: 1975 },
    cmaQueries: ["poster", "modern"],
    cmaAfterYear: 1890,
    openverseQueries: ["modern poster", "bauhaus poster", "national park poster", "alphonse mucha"],
    photoQuery: "modernist graphic design colorful geometric facade",
  },
  "contemporary-modern": {
    metQuery: "architecture OR urban",
    metDefaultMedium: "Photographs",
    metDateRange: { from: 1900, to: 1965 },
    rijksType: "photograph",
    vamQuery: "architecture photography",
    vamObjectType: "Photograph",
    cmaQueries: ["modern", "architecture"],
    cmaAfterYear: 1900,
    openverseQueries: ["minimalist architecture", "abstract painting modern art"],
    photoQuery: "minimalist contemporary architecture fine art color",
  },
  "japanese-prints": {
    metQuery: "Hokusai OR Hiroshige OR woodblock",
    metDepartmentId: 6,
    rijksType: "print",
    rijksCreators: ["Hokusai", "Hiroshige", "Utamaro"],
    vamQuery: "ukiyo-e",
    vamObjectType: "Woodblock print",
    cmaQueries: ["woodblock", "landscape"],
    openverseQueries: ["japanese woodblock", "modern poster"],
    photoQuery: "minimalist japanese architecture torii lantern art",
  },
  "botanical-minimal": {
    metQuery: "flowers OR still life",
    metDepartmentId: 11,
    metDefaultMedium: "Paintings",
    rijksType: "painting",
    rijksDescription: "still life",
    vamQuery: "botanical flower",
    vamObjectType: "Watercolour",
    cmaQueries: ["flowers", "landscape"],
    cmaType: "Painting",
    openverseQueries: ["botanical art print", "abstract painting modern art"],
    photoQuery: "minimalist botanical leaf plant fine art studio",
  },
  "impressionism-classics": {
    metQuery: "Impressionism",
    metDepartmentId: 11,
    metDefaultMedium: "Paintings",
    metDateRange: { from: 1860, to: 1925 },
    rijksType: "painting",
    rijksDescription: "impression",
    vamQuery: "impressionist",
    vamObjectType: "Oil painting",
    vamYearRange: { from: 1860, to: 1925 },
    cmaQueries: ["landscape", "modern"],
    cmaType: "Painting",
    cmaAfterYear: 1860,
    openverseQueries: ["abstract painting modern art", "botanical art print"],
    photoQuery: "dramatic sunlit landscape ocean fine art",
  },
  "bauhaus-geometric": {
    metQuery: "bauhaus OR cubism OR geometric",
    metDateRange: { from: 1905, to: 1965 },
    rijksType: "print",
    rijksDescription: "geometric",
    vamQuery: "bauhaus",
    vamYearRange: { from: 1910, to: 1975 },
    cmaQueries: ["modern", "abstract"],
    cmaAfterYear: 1905,
    openverseQueries: ["bauhaus poster", "kandinsky"],
    photoQuery: "bauhaus geometric architecture color",
  },
  "modern-abstract": {
    metQuery: "abstract OR cubism OR expressionism",
    metDepartmentId: 21,
    metDateRange: { from: 1900, to: 1965 },
    rijksType: "painting",
    rijksDescription: "abstract",
    vamQuery: "abstract",
    vamYearRange: { from: 1905, to: 1985 },
    cmaQueries: ["abstract", "modern"],
    cmaType: "Painting",
    cmaAfterYear: 1900,
    openverseQueries: ["abstract painting modern art", "kandinsky"],
    photoQuery: "contemporary abstract painting vibrant",
  },
  "midcentury-minimal": {
    metQuery: "minimalist OR color field OR constructivist",
    metDateRange: { from: 1915, to: 1985 },
    rijksType: "print",
    rijksDescription: "design",
    vamQuery: "modernist",
    vamYearRange: { from: 1925, to: 1985 },
    cmaQueries: ["modern", "abstract"],
    cmaAfterYear: 1915,
    openverseQueries: ["minimalist architecture", "bauhaus poster"],
    photoQuery: "minimalist modern design architecture",
  },
  "contemporary-photo": {
    metQuery: "architecture OR urban",
    metDefaultMedium: "Photographs",
    metDateRange: { from: 1900, to: 1965 },
    rijksType: "photograph",
    vamQuery: "architecture photography",
    vamObjectType: "Photograph",
    cmaQueries: ["modern", "landscape"],
    cmaAfterYear: 1900,
    openverseQueries: ["minimalist architecture"],
    photoQuery: "minimalist contemporary architecture fine art",
  },
  "street-pop": {
    metQuery: "poster OR lithograph OR graphic",
    metDateRange: { from: 1890, to: 1975 },
    rijksType: "print",
    rijksDescription: "poster",
    vamQuery: "pop art poster",
    vamYearRange: { from: 1950, to: 2010 },
    cmaQueries: ["poster", "modern"],
    cmaAfterYear: 1900,
    openverseQueries: ["modern poster", "bauhaus poster"],
    photoQuery: "vibrant street art mural colorful wall",
  },
  "posters-artdeco": {
    metQuery: "Art Deco OR poster OR exhibition",
    metDateRange: { from: 1890, to: 1950 },
    rijksType: "print",
    rijksDescription: "poster",
    vamQuery: "Art Deco poster",
    vamObjectType: "Poster",
    vamYearRange: { from: 1890, to: 1955 },
    cmaQueries: ["poster", "modern"],
    cmaAfterYear: 1890,
    openverseQueries: ["modern poster", "alphonse mucha"],
    photoQuery: "art deco geometric architecture pattern",
  },
  "art-nouveau": {
    metQuery: "Art Nouveau OR poster OR Jugendstil",
    metDateRange: { from: 1885, to: 1925 },
    rijksType: "print",
    rijksDescription: "poster",
    vamQuery: "Art Nouveau",
    vamObjectType: "Poster",
    vamYearRange: { from: 1885, to: 1925 },
    cmaQueries: ["poster", "modern"],
    cmaAfterYear: 1885,
    openverseQueries: ["alphonse mucha", "modern poster"],
    photoQuery: "art nouveau colorful stained glass pattern",
  },
  "ukiyo-e": {
    metQuery: "Hokusai OR Hiroshige OR woodblock",
    metDepartmentId: 6,
    rijksType: "print",
    rijksCreators: ["Hokusai", "Hiroshige", "Utamaro"],
    vamQuery: "ukiyo-e",
    vamObjectType: "Woodblock print",
    cmaQueries: ["woodblock", "landscape"],
    openverseQueries: ["japanese woodblock"],
    photoQuery: "japanese minimalist aesthetic mount fuji art",
  },
  "still-life-botanical": {
    metQuery: "flowers OR still life",
    metDepartmentId: 11,
    metDefaultMedium: "Paintings",
    rijksType: "painting",
    rijksDescription: "still life",
    vamQuery: "botanical flower",
    vamObjectType: "Watercolour",
    cmaQueries: ["flowers", "landscape"],
    cmaType: "Painting",
    openverseQueries: ["botanical art print"],
    photoQuery: "minimalist botanical fine art photography",
  },
  "maritime-nature": {
    metQuery: "sea OR marine OR mountain",
    metDepartmentId: 11,
    metDefaultMedium: "Paintings",
    rijksType: "painting",
    rijksDescription: "sea",
    vamQuery: "marine sea ship",
    vamObjectType: "Watercolour",
    cmaQueries: ["sea", "landscape"],
    cmaType: "Painting",
    openverseQueries: ["national park poster"],
    photoQuery: "minimalist ocean landscape fine art",
  },
  impressionism: {
    metQuery: "Impressionism",
    metDepartmentId: 11,
    metDefaultMedium: "Paintings",
    metDateRange: { from: 1860, to: 1920 },
    rijksType: "painting",
    rijksDescription: "impression",
    vamQuery: "impressionist",
    vamObjectType: "Oil painting",
    vamYearRange: { from: 1865, to: 1925 },
    cmaQueries: ["landscape", "modern"],
    cmaType: "Painting",
    cmaAfterYear: 1860,
    openverseQueries: ["abstract painting modern art"],
    photoQuery: "colorful floral impressionist style painting",
  },
  romanticism: {
    metQuery: "landscape",
    metDepartmentId: 11,
    metDefaultMedium: "Paintings",
    metDateRange: { from: 1770, to: 1875 },
    rijksType: "painting",
    rijksDescription: "landscape",
    vamQuery: "landscape",
    vamObjectType: "Watercolour",
    vamYearRange: { from: 1770, to: 1880 },
    cmaQueries: ["landscape"],
    cmaType: "Painting",
    openverseQueries: ["national park poster"],
    photoQuery: "dramatic misty mountain landscape fine art",
  },
  "baroque-dutch": {
    metQuery: "Dutch",
    metDepartmentId: 11,
    metDefaultMedium: "Paintings",
    metDateRange: { from: 1590, to: 1720 },
    rijksType: "painting",
    rijksCreators: [
      "Rembrandt",
      "Johannes Vermeer",
      "Frans Hals",
      "Jan Steen",
      "Jacob van Ruisdael",
    ],
    vamObjectType: "Oil painting",
    vamYearRange: { from: 1600, to: 1725 },
    cmaQueries: ["landscape"],
    cmaType: "Painting",
    openverseQueries: ["abstract painting modern art"],
    photoQuery: "chiaroscuro fine art photography",
  },
  renaissance: {
    metQuery: "*",
    metDepartmentId: 11,
    metDefaultMedium: "Paintings",
    metDateRange: { from: 1400, to: 1600 },
    rijksType: "painting",
    rijksDescription: "renaissance",
    vamCategoryId: "THES48917",
    vamObjectType: "Oil painting",
    vamYearRange: { from: 1400, to: 1610 },
    cmaQueries: ["landscape"],
    cmaType: "Painting",
    openverseQueries: ["botanical art print"],
    photoQuery: "italian architecture renaissance dome art",
  },
  portraits: {
    metQuery: "portrait",
    metDepartmentId: 11,
    metDefaultMedium: "Paintings",
    rijksType: "painting",
    rijksDescription: "portrait",
    vamQuery: "portrait",
    vamObjectType: "Oil painting",
    cmaQueries: ["portrait"],
    cmaType: "Painting",
    openverseQueries: ["alphonse mucha"],
    photoQuery: "colorful studio art portrait photography",
  },
  "classical-ancient": {
    metQuery: "*",
    metDepartmentId: 13,
    rijksType: "sculpture",
    vamQuery: "classical antiquity sculpture",
    vamYearRange: { from: -2000, to: 600 },
    cmaQueries: ["landscape"],
    openverseQueries: ["minimalist architecture"],
    photoQuery: "minimalist white marble sculpture light",
  },
  all: {
    metQuery: "*",
    metDepartmentId: 11,
    rijksType: "painting",
    vamCategoryId: "THES48917",
    vamObjectType: "Painting",
    cmaQueries: ["modern", "landscape"],
    cmaType: "Painting",
    openverseQueries: ["abstract painting modern art", "modern poster", "minimalist architecture"],
    photoQuery: "modern gallery fine art colorful",
  },
};

/** Live-verified CC0 highlight object IDs used strictly as museum fallback. */
export const CURATED_MET_CC0_IDS = [436535, 437879, 436965, 436121, 36483];

export const RIJKS_CURATED_MASTERPIECES = [
  "https://id.rijksmuseum.nl/200108369", // Vermeer - The Milkmaid
  "https://id.rijksmuseum.nl/200106038", // Rembrandt - Landscape with a Stone Bridge
];

const MET_BASE = "https://collectionapi.metmuseum.org/public/collection";
const RIJKS_SEARCH_BASE = "https://data.rijksmuseum.nl/search/collection";
const VAM_BASE = "https://api.vam.ac.uk/v2";
const CMA_BASE = "https://openaccess-api.clevelandart.org/api/artworks";
const OPENVERSE_BASE = "https://api.openverse.org/v1/images";
const PEXELS_BASE = "https://api.pexels.com/v1/search";
const UNSPLASH_BASE = "https://api.unsplash.com/search/photos";
const WIKIPEDIA_SUMMARY_BASE = "https://en.wikipedia.org/api/rest_v1/page/summary";

function cleanText(input: unknown): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function parseNumericYear(raw: unknown): number | undefined {
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.round(raw);
  if (typeof raw === "string") {
    const match = raw.match(/-?\d{3,4}/);
    if (match) {
      const n = Number(match[0]);
      if (Number.isFinite(n)) return n;
    }
  }
  return undefined;
}

export function parseArtistList(artistQuery: string): string[] {
  return artistQuery
    .split(/[;,\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2)
    .slice(0, 6);
}

function mapArtworkTypeToMetMedium(artworkType: ArtworkType): string | undefined {
  switch (artworkType) {
    case "paintings":
      return "Paintings";
    case "prints-drawings":
      return "Prints";
    case "photography":
      return "Photographs";
    default:
      return undefined;
  }
}

function mapArtworkTypeToRijksType(artworkType: ArtworkType): string | undefined {
  switch (artworkType) {
    case "paintings":
      return "painting";
    case "prints-drawings":
    case "posters-graphic":
      return "print";
    case "photography":
      return "photograph";
    default:
      return undefined;
  }
}

function mapArtworkTypeToVamFilter(
  artworkType: ArtworkType
): { kwObjectType?: string; categoryId?: string } {
  switch (artworkType) {
    case "paintings":
      return { kwObjectType: "Oil painting", categoryId: "THES48917" };
    case "prints-drawings":
      return { kwObjectType: "Print", categoryId: "THES48917" };
    case "posters-graphic":
      return { kwObjectType: "Poster" };
    case "photography":
      return { kwObjectType: "Photograph" };
    default:
      return { categoryId: "THES48917" };
  }
}

function mapArtworkTypeToCmaType(artworkType: ArtworkType): string | undefined {
  switch (artworkType) {
    case "paintings":
      return "Painting";
    case "prints-drawings":
    case "posters-graphic":
      return "Print";
    case "photography":
      return "Photograph";
    default:
      return undefined;
  }
}

export interface MetSearchUrlOptions {
  q: string;
  departmentId?: number;
  medium?: string;
  dateBegin?: number;
  dateEnd?: number;
  isHighlight?: boolean;
  artistOrCulture?: boolean;
  limit?: number;
  offset?: number;
}

export function buildMetSearchUrl(opts: MetSearchUrlOptions): string {
  const params = new URLSearchParams();
  params.set("q", opts.q.trim() || "*");
  params.set("hasImages", "true");
  if (opts.isHighlight) params.set("isHighlight", "true");
  if (opts.artistOrCulture) params.set("artistOrCulture", "true");
  if (opts.departmentId !== undefined) params.set("departmentId", String(opts.departmentId));
  if (opts.medium) params.set("medium", opts.medium);
  if (opts.dateBegin !== undefined && opts.dateEnd !== undefined) {
    params.set("dateBegin", String(opts.dateBegin));
    params.set("dateEnd", String(opts.dateEnd));
  }
  params.set("limit", String(opts.limit ?? 40));
  if (opts.offset && opts.offset > 0) params.set("offset", String(opts.offset));
  return `${MET_BASE}/v1.1/search?${params.toString()}`;
}

export function parseMetObject(
  raw: Record<string, unknown>,
  userSearchQuery?: string
): ArtworkRecord | null {
  if (raw.isPublicDomain !== true) return null;
  const objectID = typeof raw.objectID === "number" ? raw.objectID : Number(raw.objectID);
  if (!Number.isFinite(objectID) || objectID <= 0) return null;

  const title = cleanText(raw.title);
  const imageUrl = cleanText(raw.primaryImageSmall) || cleanText(raw.primaryImage);
  if (!title || !imageUrl) return null;

  const medium = cleanText(raw.medium) || cleanText(raw.classification) || undefined;
  const classification = cleanText(raw.classification) || undefined;
  const objectName = cleanText(raw.objectName) || undefined;
  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .map((t) => (t && typeof t === "object" ? cleanText((t as Record<string, unknown>).term) : ""))
        .filter(Boolean)
        .slice(0, 6)
    : undefined;

  if (
    isLowVisualQualityArtwork({
      title,
      medium,
      objectType: objectName,
      classification,
      tags,
      userSearchQuery,
    })
  ) {
    return null;
  }

  const artist = cleanText(raw.artistDisplayName) || cleanText(raw.culture) || "Unknown Master";
  const artistBio = cleanText(raw.artistDisplayBio) || undefined;
  const dateDisplay =
    cleanText(raw.objectDate) || (raw.objectBeginDate ? String(raw.objectBeginDate) : "");
  const year = parseNumericYear(raw.objectBeginDate ?? raw.objectDate);
  const styleOrDept =
    [cleanText(raw.department), cleanText(raw.period)].filter(Boolean).join(" · ") || undefined;
  const dimensions = cleanText(raw.dimensions) || undefined;
  const catalogNumber = cleanText(raw.accessionNumber) || String(objectID);
  const museumUrl =
    cleanText(raw.objectURL) || `https://www.metmuseum.org/art/collection/search/${objectID}`;

  let aspectRatio: number | undefined;
  if (Array.isArray(raw.measurements)) {
    for (const m of raw.measurements) {
      if (!m || typeof m !== "object") continue;
      const em = (m as Record<string, unknown>).elementMeasurements as
        | Record<string, unknown>
        | undefined;
      if (!em) continue;
      const w = Number(em.Width);
      const h = Number(em.Height);
      if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
        aspectRatio = Number((w / h).toFixed(3));
        break;
      }
    }
  }

  return {
    id: `met-${objectID}`,
    source: "met",
    museumName: "The Metropolitan Museum of Art",
    museumShort: "The Met · New York",
    title,
    artist,
    artistBio,
    dateDisplay,
    year,
    medium,
    styleOrDept,
    dimensions,
    catalogNumber,
    imageUrl,
    museumUrl,
    aspectRatio,
    isHighlight: raw.isHighlight === true,
    tags,
    licenseLabel: "CC0 1.0 Public Domain",
    licenseShort: "CC0",
  };
}

function hasRijksLang(node: Record<string, unknown>, aatSuffix: string): boolean {
  const langs = node.language;
  if (!Array.isArray(langs)) return false;
  return langs.some(
    (l) =>
      l &&
      typeof l === "object" &&
      typeof (l as Record<string, unknown>).id === "string" &&
      String((l as Record<string, unknown>).id).includes(aatSuffix)
  );
}

function pickLocalizedContent(entries: Array<Record<string, unknown>>): string {
  const withText = entries.filter(
    (e) => typeof e.content === "string" && cleanText(e.content).length > 0
  );
  if (withText.length === 0) return "";
  const en = withText.find((e) => hasRijksLang(e, "300388277"));
  if (en) return cleanText(en.content);
  const nl = withText.find((e) => hasRijksLang(e, "300388256"));
  if (nl) return cleanText(nl.content);
  return cleanText(withText[0]!.content);
}

function hasClassification(node: Record<string, unknown>, aatSuffix: string): boolean {
  const cls = node.classified_as;
  if (!Array.isArray(cls)) return false;
  return cls.some((c) => {
    if (!c || typeof c !== "object") return false;
    const obj = c as Record<string, unknown>;
    if (typeof obj.id === "string" && obj.id.includes(aatSuffix)) return true;
    if (Array.isArray(obj.equivalent)) {
      return obj.equivalent.some(
        (eq) =>
          eq &&
          typeof eq === "object" &&
          typeof (eq as Record<string, unknown>).id === "string" &&
          String((eq as Record<string, unknown>).id).includes(aatSuffix)
      );
    }
    return false;
  });
}

export function rewriteRijksIiifUrl(rawUrl: string): string {
  if (!rawUrl) return rawUrl;
  return rawUrl.replace(/\/full\/max\//i, "/full/1400,/");
}

export function parseRijksmuseumLinkedArt(
  uri: string,
  raw: Record<string, unknown>,
  userSearchQuery?: string
): ArtworkRecord | null {
  const identifiedBy = Array.isArray(raw.identified_by)
    ? (raw.identified_by.filter((x) => x && typeof x === "object") as Array<Record<string, unknown>>)
    : [];

  const title = pickLocalizedContent(identifiedBy.filter((x) => x.type === "Name"));
  const catalogNumber =
    cleanText(identifiedBy.find((x) => x.type === "Identifier")?.content) ||
    uri.split("/").pop() ||
    "RM";

  const subjectOf = Array.isArray(raw.subject_of)
    ? (raw.subject_of.filter((x) => x && typeof x === "object") as Array<Record<string, unknown>>)
    : [];

  let iiifRaw = "";
  let museumUrl = "";
  for (const subj of subjectOf) {
    const dcList = Array.isArray(subj.digitally_carried_by)
      ? (subj.digitally_carried_by as Array<Record<string, unknown>>)
      : [];
    for (const dc of dcList) {
      const aps = Array.isArray(dc.access_point)
        ? (dc.access_point as Array<Record<string, unknown>>)
        : [];
      for (const ap of aps) {
        const apId = cleanText(ap?.id);
        if (!apId) continue;
        if (apId.includes("iiif.micr.io") && !iiifRaw) {
          iiifRaw = apId;
        } else if (apId.startsWith("https://www.rijksmuseum.nl/") && !museumUrl) {
          museumUrl = apId;
        }
      }
    }
  }

  const imageUrl = rewriteRijksIiifUrl(iiifRaw);
  if (!title || !imageUrl) return null;

  const referred = Array.isArray(raw.referred_to_by)
    ? (raw.referred_to_by.filter((x) => x && typeof x === "object") as Array<Record<string, unknown>>)
    : [];

  const medium =
    pickLocalizedContent(referred.filter((r) => hasClassification(r, "300435429"))) || undefined;

  if (
    isLowVisualQualityArtwork({
      title,
      medium,
      userSearchQuery,
    })
  ) {
    return null;
  }

  const producedBy =
    raw.produced_by && typeof raw.produced_by === "object"
      ? (raw.produced_by as Record<string, unknown>)
      : null;

  let artist = "";
  if (producedBy) {
    const prodRefs = Array.isArray(producedBy.referred_to_by)
      ? (producedBy.referred_to_by as Array<Record<string, unknown>>)
      : [];
    artist = pickLocalizedContent(prodRefs.filter((r) => hasClassification(r, "300435416")));
    if (!artist && Array.isArray(producedBy.part)) {
      for (const part of producedBy.part as Array<Record<string, unknown>>) {
        const actors = Array.isArray(part?.carried_out_by)
          ? (part.carried_out_by as Array<Record<string, unknown>>)
          : [];
        for (const actor of actors) {
          const notations = Array.isArray(actor?.notation)
            ? (actor.notation as Array<Record<string, unknown>>)
            : [];
          const enNot = notations.find((n) => n["@language"] === "en");
          const val = cleanText((enNot ?? notations[0])?.["@value"]);
          if (val) {
            artist = val;
            break;
          }
        }
        if (artist) break;
      }
    }
  }
  if (!artist) artist = "Unknown Master";

  const timespan =
    producedBy?.timespan && typeof producedBy.timespan === "object"
      ? (producedBy.timespan as Record<string, unknown>)
      : null;
  const dateDisplay =
    timespan && Array.isArray(timespan.identified_by)
      ? pickLocalizedContent(timespan.identified_by as Array<Record<string, unknown>>)
      : "";
  const year = parseNumericYear(timespan?.begin_of_the_begin ?? dateDisplay);

  const dimensions =
    pickLocalizedContent(referred.filter((r) => hasClassification(r, "300435430"))) || undefined;

  const descriptionCandidates = referred.filter(
    (r) =>
      hasClassification(r, "300404670") ||
      (!hasClassification(r, "300026687") &&
        !hasClassification(r, "300435429") &&
        !hasClassification(r, "300435430") &&
        !hasClassification(r, "300444174") &&
        typeof r.content === "string" &&
        r.content.length > 45)
  );
  const description = pickLocalizedContent(descriptionCandidates) || undefined;

  let widthCm: number | undefined;
  let heightCm: number | undefined;
  if (Array.isArray(raw.dimension)) {
    for (const dim of raw.dimension as Array<Record<string, unknown>>) {
      const val = Number(dim?.value);
      if (!Number.isFinite(val) || val <= 0) continue;
      if (hasClassification(dim, "300055644")) heightCm = val;
      if (hasClassification(dim, "300055647")) widthCm = val;
    }
  }
  const aspectRatio =
    widthCm && heightCm ? Number((widthCm / heightCm).toFixed(3)) : undefined;

  const idSuffix = uri.split("/").pop() || catalogNumber;

  return {
    id: `rijks-${idSuffix}`,
    source: "rijksmuseum",
    museumName: "Rijksmuseum",
    museumShort: "Rijksmuseum · Amsterdam",
    title,
    artist,
    dateDisplay,
    year,
    medium,
    dimensions,
    description,
    catalogNumber,
    imageUrl,
    museumUrl:
      museumUrl || `https://www.rijksmuseum.nl/en/collection/${encodeURIComponent(catalogNumber)}`,
    aspectRatio,
    isHighlight: RIJKS_CURATED_MASTERPIECES.includes(uri),
    licenseLabel: "CC0 1.0 Public Domain",
    licenseShort: "CC0",
  };
}

export function parseVamRecord(
  summary: Record<string, unknown>,
  detail?: Record<string, unknown> | null,
  iiifInfo?: { width?: number; height?: number } | null,
  userSearchQuery?: string
): ArtworkRecord | null {
  const sys = cleanText(summary.systemNumber);
  const imageId = cleanText(summary._primaryImageId);
  if (!sys || !imageId) return null;

  const rec =
    detail?.record && typeof detail.record === "object"
      ? (detail.record as Record<string, unknown>)
      : null;

  const detailTitle = Array.isArray(rec?.titles)
    ? cleanText((rec.titles[0] as Record<string, unknown> | undefined)?.title)
    : "";
  const title = detailTitle || cleanText(summary._primaryTitle);
  if (!title) return null;

  const objectType = cleanText(summary.objectType) || undefined;
  const medium =
    cleanText(rec?.materialsAndTechniques) || objectType || undefined;

  if (
    isLowVisualQualityArtwork({
      title,
      medium,
      objectType,
      userSearchQuery,
    })
  ) {
    return null;
  }

  const makerObj = summary._primaryMaker as Record<string, unknown> | undefined;
  const detailMaker = Array.isArray(rec?.artistMakerPerson)
    ? cleanText(
        ((rec.artistMakerPerson[0] as Record<string, unknown> | undefined)?.name as
          | Record<string, unknown>
          | undefined)?.text
      )
    : "";
  const artist = cleanText(makerObj?.name) || detailMaker || "Unknown Master";

  const detailDate = Array.isArray(rec?.productionDates)
    ? cleanText(
        ((rec.productionDates[0] as Record<string, unknown> | undefined)?.date as
          | Record<string, unknown>
          | undefined)?.text
      )
    : "";
  const dateDisplay = cleanText(summary._primaryDate) || detailDate;
  const year = parseNumericYear(dateDisplay);

  const styles = Array.isArray(rec?.styles)
    ? (rec.styles as Array<Record<string, unknown>>)
        .map((s) => cleanText(s?.text))
        .filter(Boolean)
    : [];
  const styleOrDept =
    [styles.join(", "), objectType].filter(Boolean).join(" · ") || undefined;

  const description =
    cleanText(rec?.summaryDescription) || cleanText(rec?.briefDescription) || undefined;

  const aspectRatio =
    iiifInfo?.width && iiifInfo?.height && iiifInfo.height > 0
      ? Number((iiifInfo.width / iiifInfo.height).toFixed(3))
      : undefined;

  const detailMeta =
    detail?.meta && typeof detail.meta === "object"
      ? (detail.meta as Record<string, unknown>)
      : null;
  const metaImages =
    detailMeta?.images && typeof detailMeta.images === "object"
      ? (detailMeta.images as Record<string, unknown>)
      : null;
  const firstImgMeta = Array.isArray(metaImages?._images_meta)
    ? (metaImages._images_meta[0] as Record<string, unknown> | undefined)
    : undefined;
  const vamCopyright =
    cleanText(firstImgMeta?.copyright) || "© Victoria and Albert Museum, London";

  return {
    id: `vam-${sys}`,
    source: "vam",
    museumName: "Victoria and Albert Museum",
    museumShort: "V&A · London",
    title,
    artist,
    dateDisplay,
    year,
    medium,
    styleOrDept,
    description,
    catalogNumber: sys,
    imageUrl: `https://framemark.vam.ac.uk/collections/${encodeURIComponent(imageId)}/full/!1400,1400/0/default.jpg`,
    museumUrl: `https://collections.vam.ac.uk/item/${encodeURIComponent(sys)}`,
    aspectRatio,
    licenseLabel: `${vamCopyright} (Non-Commercial)`,
    licenseShort: "© V&A · Non-Commercial",
  };
}

export function parseCmaArtwork(
  raw: Record<string, unknown>,
  userSearchQuery?: string
): ArtworkRecord | null {
  if (raw.share_license_status !== "CC0") return null;
  const cmaId = typeof raw.id === "number" ? raw.id : Number(raw.id);
  if (!Number.isFinite(cmaId) || cmaId <= 0) return null;

  const images =
    raw.images && typeof raw.images === "object"
      ? (raw.images as Record<string, unknown>)
      : null;
  const webImg =
    images?.web && typeof images.web === "object"
      ? (images.web as Record<string, unknown>)
      : null;
  const imageUrl = cleanText(webImg?.url);
  const title = cleanText(raw.title);
  if (!title || !imageUrl || !imageUrl.startsWith("http")) return null;

  const type = cleanText(raw.type) || undefined;
  const technique = cleanText(raw.technique) || type || undefined;
  const department = cleanText(raw.department) || undefined;

  if (
    isLowVisualQualityArtwork({
      title,
      medium: technique,
      objectType: type,
      classification: department,
      userSearchQuery,
    })
  ) {
    return null;
  }

  const creators = Array.isArray(raw.creators)
    ? (raw.creators.filter((c) => c && typeof c === "object") as Array<Record<string, unknown>>)
    : [];
  const primaryCreator = creators[0];
  const artist =
    cleanText(primaryCreator?.name) ||
    cleanText(primaryCreator?.description) ||
    "Unknown Master";
  const rawOrigin = cleanText(primaryCreator?.origin).replace(/^\(|\)$/g, "").trim();
  const artistBio = rawOrigin || undefined;

  const dateDisplay = cleanText(raw.creation_date);
  const year = parseNumericYear(raw.creation_date_earliest ?? raw.creation_date);
  const description = cleanText(raw.wall_description) || undefined;
  const catalogNumber = cleanText(raw.accession_number) || String(cmaId);
  const museumUrl = cleanText(raw.url) || `https://www.clevelandart.org/art/${cmaId}`;

  let dimensions: string | undefined;
  const dimsObj =
    raw.dimensions && typeof raw.dimensions === "object"
      ? (raw.dimensions as Record<string, unknown>)
      : null;
  const unframed =
    (dimsObj?.unframed as Record<string, unknown> | undefined) ??
    (dimsObj?.framed as Record<string, unknown> | undefined);
  if (unframed) {
    const dimW = Number(unframed.width);
    const dimH = Number(unframed.height);
    if (Number.isFinite(dimW) && Number.isFinite(dimH) && dimW > 0 && dimH > 0) {
      dimensions = `${Math.round(dimH * 100)} × ${Math.round(dimW * 100)} cm`;
    }
  }

  const imgW = Number(webImg?.width);
  const imgH = Number(webImg?.height);
  const aspectRatio =
    Number.isFinite(imgW) && Number.isFinite(imgH) && imgW > 0 && imgH > 0
      ? Number((imgW / imgH).toFixed(3))
      : undefined;

  return {
    id: `cma-${cmaId}`,
    source: "cma",
    museumName: "Cleveland Museum of Art",
    museumShort: "CMA · Cleveland",
    title,
    artist,
    artistBio,
    dateDisplay,
    year,
    medium: technique,
    styleOrDept: department,
    dimensions,
    description,
    catalogNumber,
    imageUrl,
    museumUrl,
    aspectRatio,
    isHighlight: true,
    licenseLabel: "CC0 1.0 Public Domain",
    licenseShort: "CC0",
  };
}

export function parseOpenverseItem(
  raw: Record<string, unknown>,
  userSearchQuery?: string
): ArtworkRecord | null {
  if (raw.mature === true) return null;
  const license = cleanText(raw.license).toLowerCase();
  if (license !== "cc0" && license !== "pdm") return null;

  const filetype = cleanText(raw.filetype).toLowerCase();
  if (filetype === "svg" || filetype === "gif") return null;

  const id = cleanText(raw.id);
  const imageUrl = cleanText(raw.url);
  let title = cleanText(raw.title);
  if (!id || !imageUrl || !imageUrl.startsWith("http") || !title) return null;

  const width = Number(raw.width);
  const height = Number(raw.height);
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0 ||
    ((width < 800 || height < 800) && Math.max(width, height) < 1100)
  ) {
    return null;
  }

  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .map((t) => (t && typeof t === "object" ? cleanText((t as Record<string, unknown>).name) : ""))
        .filter(Boolean)
        .slice(0, 6)
    : undefined;

  if (
    isLowVisualQualityArtwork({
      title,
      tags,
      userSearchQuery,
    })
  ) {
    return null;
  }

  let artist = cleanText(raw.creator);
  const rawPossessive = title.match(/^([A-ZÀ-ÿ][^']+?)\s+'s\s+(.+)$/);
  if (rawPossessive) {
    if (!artist) artist = rawPossessive[1]!.trim();
    title = rawPossessive[2]!.trim();
  } else {
    const byMatch = title.match(/^(.+?)\s+by\s+([A-ZÀ-ÿ][^,()]{3,42})$/);
    if (byMatch) {
      title = byMatch[1]!.trim();
      if (!artist) artist = byMatch[2]!.trim();
    }
  }

  const providerSource = cleanText(raw.source).toLowerCase();
  if (!artist) {
    artist =
      providerSource === "stocksnap"
        ? "StockSnap Photographer"
        : "Rawpixel Public Domain Archive";
  }

  const yearMatch = title.match(/\b(1[6-9]\d{2}|20[0-2]\d)\b/);
  const year = yearMatch ? Number(yearMatch[1]) : undefined;
  const dateDisplay = year ? String(year) : "Open Access";

  const museumName =
    providerSource === "rawpixel"
      ? "Openverse · Rawpixel"
      : providerSource === "stocksnap"
        ? "Openverse · StockSnap"
        : "Openverse Archive";

  return {
    id: `ov-${id.slice(0, 16)}`,
    source: "openverse",
    museumName,
    museumShort: license === "pdm" ? "Openverse · PDM" : "Openverse · CC0",
    title,
    artist,
    dateDisplay,
    year,
    medium: providerSource === "stocksnap" ? "Contemporary Photography" : "Curated Open Access Art",
    imageUrl,
    museumUrl: cleanText(raw.foreign_landing_url) || "https://openverse.org/",
    aspectRatio: Number((width / height).toFixed(3)),
    isHighlight: true,
    tags,
    licenseLabel: license === "pdm" ? "Public Domain Mark 1.0" : "CC0 1.0 Public Domain",
    licenseShort: license === "pdm" ? "PDM" : "CC0",
  };
}

export function parseUnsplashPhoto(raw: Record<string, unknown>): ArtworkRecord | null {
  const id = cleanText(raw.id);
  const urls =
    raw.urls && typeof raw.urls === "object"
      ? (raw.urls as Record<string, unknown>)
      : null;
  const imageUrl = cleanText(urls?.regular) || cleanText(urls?.full);
  const user =
    raw.user && typeof raw.user === "object"
      ? (raw.user as Record<string, unknown>)
      : null;
  const artist = cleanText(user?.name);

  if (!id || !imageUrl || !imageUrl.startsWith("http") || !artist) {
    return null;
  }

  const desc = cleanText(raw.description);
  const alt = cleanText(raw.alt_description);
  const rawTitle = desc || alt || "Contemporary Photography";
  const title = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1);
  const description = desc && alt && desc !== alt ? alt : undefined;
  const createdAt = cleanText(raw.created_at);
  const year = parseNumericYear(createdAt);
  const dateDisplay = year ? String(year) : "Contemporary";

  const width = Number(raw.width);
  const height = Number(raw.height);
  const aspectRatio =
    Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0
      ? Number((width / height).toFixed(3))
      : undefined;

  const links =
    raw.links && typeof raw.links === "object"
      ? (raw.links as Record<string, unknown>)
      : null;
  const baseHtml = cleanText(links?.html) || "https://unsplash.com/";
  const sep = baseHtml.includes("?") ? "&" : "?";
  const museumUrl = `${baseHtml}${sep}utm_source=openpaper_hub&utm_medium=referral`;

  return {
    id: `unsplash-${id}`,
    source: "unsplash",
    museumName: "Unsplash Curated",
    museumShort: "Unsplash",
    title,
    artist,
    artistBio: cleanText(user?.location) || undefined,
    dateDisplay,
    year,
    medium: "Contemporary Fine Art Photography",
    description,
    imageUrl,
    museumUrl,
    aspectRatio,
    isHighlight: true,
    licenseLabel: "Unsplash License (Free · Attribution)",
    licenseShort: "Unsplash",
  };
}

export function parsePexelsPhoto(raw: Record<string, unknown>): ArtworkRecord | null {
  const numId = typeof raw.id === "number" ? raw.id : Number(raw.id);
  const src =
    raw.src && typeof raw.src === "object"
      ? (raw.src as Record<string, unknown>)
      : null;
  const imageUrl =
    cleanText(src?.large2x) || cleanText(src?.large) || cleanText(src?.original);
  const artist = cleanText(raw.photographer);

  if (!Number.isFinite(numId) || numId <= 0 || !imageUrl || !imageUrl.startsWith("http") || !artist) {
    return null;
  }

  const rawAlt = cleanText(raw.alt) || "Contemporary Fine Art Photography";
  const title = rawAlt.charAt(0).toUpperCase() + rawAlt.slice(1);
  const width = Number(raw.width);
  const height = Number(raw.height);
  const aspectRatio =
    Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0
      ? Number((width / height).toFixed(3))
      : undefined;

  return {
    id: `pexels-${numId}`,
    source: "pexels",
    museumName: "Pexels Curated",
    museumShort: "Pexels",
    title,
    artist,
    dateDisplay: "Contemporary",
    year: 2025,
    medium: "Contemporary Photography & Architecture",
    imageUrl,
    museumUrl: cleanText(raw.url) || `https://www.pexels.com/photo/${numId}/`,
    aspectRatio,
    isHighlight: true,
    licenseLabel: "Pexels License (Free · Attribution)",
    licenseShort: "Pexels",
  };
}

export async function resolveCuratedWikiImage(
  slug: string,
  fetchJson: JsonFetcher,
  cacheRoot: string
): Promise<string | null> {
  if (!slug.trim()) return null;
  try {
    const { data } = await cachedPluginData<{
      originalimage?: { source?: string };
      thumbnail?: { source?: string };
    }>(
      cacheRoot,
      `art-wp-summary-${slug}`,
      7 * 24 * 60 * 60 * 1000,
      () => fetchJson(`${WIKIPEDIA_SUMMARY_BASE}/${encodeURIComponent(slug)}`, 10_000)
    );
    const orig = cleanText(data.originalimage?.source);
    const thumb = cleanText(data.thumbnail?.source);
    return orig || thumb || null;
  } catch {
    return null;
  }
}

export function matchesOrientation(
  aspectRatio: number | undefined,
  target: "portrait" | "landscape"
): boolean {
  if (!aspectRatio || !Number.isFinite(aspectRatio)) return true;
  if (aspectRatio >= 0.85 && aspectRatio <= 1.15) return true;
  return target === "portrait" ? aspectRatio < 1.05 : aspectRatio > 0.95;
}

function getLocalDateKey(now: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function filterAndSelectArtwork(
  candidates: ArtworkRecord[],
  options: {
    orientation: "portrait" | "landscape";
    orientationFilter: ArtOrientationFilter;
    selectionMode: ArtSelectionMode;
    epoch: ArtEpoch;
    stylePreset?: ArtStylePreset;
    searchQuery?: string;
    artistQuery: string;
    recentIds: string[];
    now: Date;
    timezone: string;
    seedSuffix: string;
  }
): {
  artwork: ArtworkRecord | null;
  fallbackCandidates: ArtworkRecord[];
  nextRecentIds: string[];
  relaxedNote?: string;
} {
  if (candidates.length === 0) {
    return { artwork: null, fallbackCandidates: [], nextRecentIds: options.recentIds };
  }

  let pool = [...candidates];
  let relaxedNote: string | undefined;

  const styleProfile = options.stylePreset ? STYLE_PROFILES[options.stylePreset] : undefined;
  const effectiveYearRange =
    options.epoch !== "all"
      ? EPOCH_RANGES[options.epoch]
      : !options.artistQuery.trim() && !options.searchQuery?.trim()
        ? styleProfile?.metDateRange ?? styleProfile?.vamYearRange
        : undefined;

  if (effectiveYearRange) {
    const inEpoch = pool.filter(
      (a) =>
        a.source === "curated" ||
        a.source === "pexels" ||
        a.source === "unsplash" ||
        a.source === "openverse" ||
        a.year === undefined ||
        (a.year >= effectiveYearRange.from && a.year <= effectiveYearRange.to)
    );
    if (inEpoch.length > 0) {
      pool = inEpoch;
    }
  }

  const artists = parseArtistList(options.artistQuery);
  if (artists.length > 0) {
    const matchedArtists = pool.filter((a) => {
      const hay = `${a.artist} ${a.title} ${(a.tags ?? []).join(" ")}`.toLowerCase();
      return artists.some((q) => hay.includes(q.toLowerCase()));
    });
    if (matchedArtists.length > 0) {
      pool = matchedArtists;
    }
  }

  if (options.searchQuery?.trim()) {
    const terms = options.searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    if (terms.length > 0) {
      const matchedQuery = pool.filter((a) => {
        const hay = `${a.title} ${a.artist} ${a.description ?? ""} ${a.medium ?? ""} ${(a.tags ?? []).join(" ")}`.toLowerCase();
        return terms.some((t) => hay.includes(t));
      });
      if (matchedQuery.length > 0) {
        pool = matchedQuery;
      }
    }
  }

  if (options.orientationFilter !== "all") {
    const oriented = pool.filter((a) => matchesOrientation(a.aspectRatio, options.orientation));
    if (oriented.length > 0) {
      pool = oriented;
    } else if (options.orientationFilter === "only-matching") {
      relaxedNote = "orientation-relaxed";
    }
  }

  if (options.selectionMode === "daily") {
    const dateKey = getLocalDateKey(options.now, options.timezone);
    const seed = stableHash(`${dateKey}:${options.seedSuffix}:${options.orientation}`);
    const idx = seed % pool.length;
    const picked = pool[idx]!;
    const fallbackCandidates: ArtworkRecord[] = [];
    for (let offset = 1; offset < pool.length && fallbackCandidates.length < 4; offset++) {
      fallbackCandidates.push(pool[(idx + offset) % pool.length]!);
    }
    return {
      artwork: picked,
      fallbackCandidates,
      nextRecentIds: options.recentIds,
      relaxedNote,
    };
  }

  const recentSet = new Set(options.recentIds);
  let unseen = pool.filter((a) => !recentSet.has(a.id));
  let baseRecent = options.recentIds;

  if (unseen.length === 0) {
    const lastShown = options.recentIds[options.recentIds.length - 1];
    unseen = pool.length > 1 && lastShown ? pool.filter((a) => a.id !== lastShown) : pool;
    baseRecent = lastShown ? [lastShown] : [];
  }

  const pickedIdx = Math.floor(Math.random() * unseen.length);
  const picked = unseen[pickedIdx]!;
  const fallbackCandidates = [
    ...unseen.filter((a) => a.id !== picked.id),
    ...pool.filter((a) => a.id !== picked.id && !unseen.some((u) => u.id === a.id)),
  ].slice(0, 4);

  const nextRecentIds = [...baseRecent.filter((id) => id !== picked.id), picked.id].slice(-30);
  return { artwork: picked, fallbackCandidates, nextRecentIds, relaxedNote };
}

function getEffectiveDateRange(
  epoch: ArtEpoch,
  styleProfile: StyleProfile,
  hasExplicitSearch: boolean
): { from: number; to: number } | undefined {
  if (epoch !== "all") return EPOCH_RANGES[epoch];
  if (!hasExplicitSearch && styleProfile.metDateRange) return styleProfile.metDateRange;
  return undefined;
}

async function fetchMetPool(
  query: ArtGalleryQueryConfig,
  fetchJson: JsonFetcher,
  cacheRoot: string
): Promise<ArtworkRecord[]> {
  const profile = STYLE_PROFILES[query.stylePreset];
  const artists = parseArtistList(query.artistQuery);
  const medium =
    mapArtworkTypeToMetMedium(query.artworkType) ??
    (!query.artistQuery && !query.searchQuery ? profile.metDefaultMedium : undefined);

  const dateRange = getEffectiveDateRange(
    query.epoch,
    profile,
    artists.length > 0 || Boolean(query.searchQuery.trim())
  );

  const searchTerms =
    artists.length > 0 ? artists.slice(0, 3) : [query.searchQuery.trim() || profile.metQuery];
  const idLists = await Promise.all(
    searchTerms.map(async (term) => {
      const searchUrl = buildMetSearchUrl({
        q: term,
        departmentId:
          artists.length === 0 && !query.searchQuery.trim() ? profile.metDepartmentId : undefined,
        medium,
        dateBegin: dateRange?.from,
        dateEnd: dateRange?.to,
        isHighlight: query.highlightsOnly,
        artistOrCulture: artists.length > 0,
        limit: 35,
      });
      try {
        const res = await cachedPluginData<{ total?: number; objectIDs?: number[] | null }>(
          cacheRoot,
          `art-met-search-${searchUrl}`,
          12 * 60 * 60 * 1000,
          () => fetchJson(searchUrl, 10_000)
        );
        return Array.isArray(res.data.objectIDs) ? res.data.objectIDs : [];
      } catch {
        return [];
      }
    })
  );

  const uniqueIds: number[] = [];
  const seen = new Set<number>();
  const maxLen = Math.max(0, ...idLists.map((l) => l.length));
  for (let i = 0; i < maxLen && uniqueIds.length < 14; i++) {
    for (const list of idLists) {
      const id = list[i];
      if (id && !seen.has(id)) {
        seen.add(id);
        uniqueIds.push(id);
      }
    }
  }

  const parsed = await Promise.all(
    uniqueIds.map(async (id) => {
      try {
        const { data } = await cachedPluginData<Record<string, unknown>>(
          cacheRoot,
          `art-met-obj-${id}`,
          7 * 24 * 60 * 60 * 1000,
          () => fetchJson(`${MET_BASE}/v1/objects/${id}`, 9_000)
        );
        return parseMetObject(data, query.searchQuery);
      } catch {
        return null;
      }
    })
  );

  return parsed.filter((x): x is ArtworkRecord => x !== null);
}

async function fetchRijksPool(
  query: ArtGalleryQueryConfig,
  fetchJson: JsonFetcher,
  cacheRoot: string
): Promise<ArtworkRecord[]> {
  const profile = STYLE_PROFILES[query.stylePreset];
  const artists = parseArtistList(query.artistQuery);
  const typeParam = mapArtworkTypeToRijksType(query.artworkType) ?? profile.rijksType;

  let searchQueries: Array<{ creator?: string; description?: string; type?: string }> = [];
  if (artists.length > 0) {
    searchQueries = artists.slice(0, 3).map((creator) => ({
      creator,
      description: query.searchQuery.trim() || undefined,
      type: typeParam,
    }));
  } else if (query.searchQuery.trim()) {
    searchQueries = [
      {
        description: query.searchQuery.trim(),
        type: typeParam,
      },
    ];
  } else if (profile.rijksCreators && profile.rijksCreators.length > 0) {
    searchQueries = profile.rijksCreators.slice(0, 3).map((creator) => ({
      creator,
      type: typeParam,
    }));
  } else {
    searchQueries = [
      {
        description: profile.rijksDescription,
        type: typeParam,
      },
    ];
  }

  const urisPerQuery = await Promise.all(
    searchQueries.map(async (sq) => {
      const params = new URLSearchParams({ imageAvailable: "true" });
      if (sq.type) params.set("type", sq.type);
      if (sq.creator) params.set("creator", sq.creator);
      if (sq.description) params.set("description", sq.description);
      const url = `${RIJKS_SEARCH_BASE}?${params.toString()}`;
      try {
        const { data } = await cachedPluginData<{ orderedItems?: Array<{ id?: string }> }>(
          cacheRoot,
          `art-rijks-search-${url}`,
          12 * 60 * 60 * 1000,
          () => fetchJson(url, 10_000)
        );
        return (data.orderedItems ?? [])
          .map((item) => item?.id)
          .filter((u): u is string => typeof u === "string" && u.startsWith("http"));
      } catch {
        return [];
      }
    })
  );

  const selectedUris: string[] = [];
  const seen = new Set<string>();
  const maxLen = Math.max(0, ...urisPerQuery.map((l) => l.length));
  for (let i = 0; i < maxLen && selectedUris.length < 12; i++) {
    for (const list of urisPerQuery) {
      const strideIdx = list.length > 24 ? (i * 3) % list.length : i;
      const uri = list[strideIdx];
      if (uri && !seen.has(uri)) {
        seen.add(uri);
        selectedUris.push(uri);
      }
    }
  }

  const parsed = await Promise.all(
    selectedUris.map(async (uri) => {
      try {
        const { data } = await cachedPluginData<Record<string, unknown>>(
          cacheRoot,
          `art-rijks-obj-${uri}`,
          7 * 24 * 60 * 60 * 1000,
          () => fetchJson(uri, 9_000)
        );
        return parseRijksmuseumLinkedArt(uri, data, query.searchQuery);
      } catch {
        return null;
      }
    })
  );

  return parsed.filter((x): x is ArtworkRecord => x !== null);
}

async function fetchVamPool(
  query: ArtGalleryQueryConfig,
  fetchJson: JsonFetcher,
  cacheRoot: string
): Promise<ArtworkRecord[]> {
  const profile = STYLE_PROFILES[query.stylePreset];
  const artists = parseArtistList(query.artistQuery);
  const typeFilter = mapArtworkTypeToVamFilter(query.artworkType);

  const epochRange =
    query.epoch !== "all"
      ? EPOCH_RANGES[query.epoch]
      : artists.length === 0 && !query.searchQuery.trim()
        ? profile.vamYearRange
        : undefined;

  const queries = artists.length > 0 ? artists.slice(0, 3) : [""];
  const summariesPerQuery = await Promise.all(
    queries.map(async (actor) => {
      const params = new URLSearchParams({
        images_exist: "1",
        image_restrict: "2",
        page_size: "25",
      });
      if (actor) params.set("q_actor", actor);
      const qTerm = query.searchQuery.trim() || (!actor ? profile.vamQuery : undefined);
      if (qTerm) params.set("q", qTerm);

      const kwObjType =
        query.artworkType === "paintings" && profile.vamObjectType
          ? profile.vamObjectType
          : typeFilter.kwObjectType ?? profile.vamObjectType;
      if (kwObjType) params.set("kw_object_type", kwObjType);
      const catId = typeFilter.categoryId ?? profile.vamCategoryId;
      if (catId && !kwObjType) params.set("id_category", catId);

      if (epochRange) {
        params.set("year_made_from", String(epochRange.from));
        params.set("year_made_to", String(epochRange.to));
      }

      const url = `${VAM_BASE}/objects/search?${params.toString()}`;
      try {
        const { data } = await cachedPluginData<{ records?: Array<Record<string, unknown>> }>(
          cacheRoot,
          `art-vam-search-${url}`,
          12 * 60 * 60 * 1000,
          () => fetchJson(url, 10_000)
        );
        let recs = (data.records ?? []).filter(
          (r) => typeof r?._primaryImageId === "string" && String(r._primaryImageId).length > 0
        );
        if (recs.length === 0 && actor && kwObjType && catId) {
          const fallbackParams = new URLSearchParams({
            images_exist: "1",
            image_restrict: "2",
            page_size: "25",
            q_actor: actor,
            id_category: catId,
          });
          if (qTerm) fallbackParams.set("q", qTerm);
          if (epochRange) {
            fallbackParams.set("year_made_from", String(epochRange.from));
            fallbackParams.set("year_made_to", String(epochRange.to));
          }
          const fbUrl = `${VAM_BASE}/objects/search?${fallbackParams.toString()}`;
          const fb = await cachedPluginData<{ records?: Array<Record<string, unknown>> }>(
            cacheRoot,
            `art-vam-search-${fbUrl}`,
            12 * 60 * 60 * 1000,
            () => fetchJson(fbUrl, 10_000)
          );
          recs = (fb.data.records ?? []).filter(
            (r) => typeof r?._primaryImageId === "string" && String(r._primaryImageId).length > 0
          );
        }
        return recs;
      } catch {
        return [];
      }
    })
  );

  const pickedSummaries: Array<Record<string, unknown>> = [];
  const seenSys = new Set<string>();
  for (const list of summariesPerQuery) {
    for (const r of list) {
      const sys = cleanText(r.systemNumber);
      if (!sys || seenSys.has(sys)) continue;
      seenSys.add(sys);
      pickedSummaries.push(r);
      if (pickedSummaries.length >= 10) break;
    }
    if (pickedSummaries.length >= 10) break;
  }

  const resolved = await Promise.all(
    pickedSummaries.map(async (sum) => {
      const sys = cleanText(sum.systemNumber);
      const imgId = cleanText(sum._primaryImageId);
      const [detail, iiifInfo] = await Promise.all([
        cachedPluginData<Record<string, unknown>>(
          cacheRoot,
          `art-vam-obj-${sys}`,
          7 * 24 * 60 * 60 * 1000,
          () => fetchJson(`${VAM_BASE}/object/${encodeURIComponent(sys)}`, 9_000)
        )
          .then((r) => r.data)
          .catch(() => null),
        cachedPluginData<{ width?: number; height?: number }>(
          cacheRoot,
          `art-vam-iiif-${imgId}`,
          7 * 24 * 60 * 60 * 1000,
          () =>
            fetchJson(
              `https://framemark.vam.ac.uk/collections/${encodeURIComponent(imgId)}/info.json`,
              6_000
            )
        )
          .then((r) => r.data)
          .catch(() => null),
      ]);
      return parseVamRecord(sum, detail, iiifInfo, query.searchQuery);
    })
  );

  return resolved.filter((x): x is ArtworkRecord => x !== null);
}

async function fetchCmaPool(
  query: ArtGalleryQueryConfig,
  fetchJson: JsonFetcher,
  cacheRoot: string
): Promise<ArtworkRecord[]> {
  const profile = STYLE_PROFILES[query.stylePreset];
  const artists = parseArtistList(query.artistQuery);
  const cmaType =
    mapArtworkTypeToCmaType(query.artworkType) ??
    (!query.artistQuery.trim() && !query.searchQuery.trim() ? profile.cmaType : undefined);

  const searchTerms =
    artists.length > 0
      ? artists.slice(0, 2)
      : query.searchQuery.trim()
        ? [query.searchQuery.trim()]
        : profile.cmaQueries.slice(0, 2);

  const dateRange =
    query.epoch !== "all"
      ? EPOCH_RANGES[query.epoch]
      : artists.length === 0 && !query.searchQuery.trim() && profile.cmaAfterYear
        ? { from: profile.cmaAfterYear, to: 2030 }
        : undefined;

  const lists = await Promise.all(
    searchTerms.map(async (term) => {
      const params = new URLSearchParams({
        cc0: "1",
        has_image: "1",
        limit: "25",
      });
      if (term) params.set("q", term);
      if (cmaType) params.set("type", cmaType);
      if (dateRange) {
        if (dateRange.from > -1000) params.set("created_after", String(dateRange.from));
        if (dateRange.to < 2025) params.set("created_before", String(dateRange.to));
      }
      const url = `${CMA_BASE}/?${params.toString()}`;
      try {
        const { data } = await cachedPluginData<{ data?: Array<Record<string, unknown>> }>(
          cacheRoot,
          `art-cma-search-${url}`,
          12 * 60 * 60 * 1000,
          () => fetchJson(url, 10_000)
        );
        return (data.data ?? [])
          .map((item) => parseCmaArtwork(item, query.searchQuery))
          .filter((x): x is ArtworkRecord => x !== null);
      } catch {
        return [];
      }
    })
  );

  return interleavePools(lists).slice(0, 16);
}

async function fetchOpenversePool(
  query: ArtGalleryQueryConfig,
  orientation: "portrait" | "landscape",
  fetchJson: JsonFetcher,
  cacheRoot: string,
  rotationCounter = 0
): Promise<ArtworkRecord[]> {
  const profile = STYLE_PROFILES[query.stylePreset];
  const artists = parseArtistList(query.artistQuery);

  // Strictly dispatch ONLY ONE polite query per fetch with page_size=18 (anonymous Openverse cap is 20)
  // and cache for 24h to prevent HTTP 401/429 rate limits.
  const chosenTerm =
    query.searchQuery.trim() ||
    artists[0] ||
    profile.openverseQueries[rotationCounter % profile.openverseQueries.length]!;

  const params = new URLSearchParams({
    q: chosenTerm,
    source: "rawpixel,stocksnap",
    license: "cc0,pdm",
    size: "large",
    mature: "false",
    page_size: "18",
  });
  if (query.orientationFilter === "only-matching") {
    params.set("aspect_ratio", orientation === "portrait" ? "tall" : "wide");
  }

  const url = `${OPENVERSE_BASE}/?${params.toString()}`;
  try {
    const { data } = await cachedPluginData<{ results?: Array<Record<string, unknown>> }>(
      cacheRoot,
      `art-ov-search-${url}`,
      24 * 60 * 60 * 1000,
      () => fetchJson(url, 10_000)
    );
    return (data.results ?? [])
      .map((item) => parseOpenverseItem(item, query.searchQuery))
      .filter((x): x is ArtworkRecord => x !== null);
  } catch {
    return [];
  }
}

async function fetchPexelsPool(
  query: ArtGalleryQueryConfig,
  orientation: "portrait" | "landscape",
  fetchJson: JsonFetcher,
  cacheRoot: string
): Promise<ArtworkRecord[]> {
  const key = query.pexelsApiKey?.trim();
  if (!key) return [];

  const profile = STYLE_PROFILES[query.stylePreset];
  const term =
    query.searchQuery.trim() ||
    parseArtistList(query.artistQuery)[0] ||
    profile.photoQuery;

  const params = new URLSearchParams({
    query: term,
    per_page: "20",
  });
  if (query.orientationFilter !== "all") {
    params.set("orientation", orientation);
  }
  const url = `${PEXELS_BASE}?${params.toString()}`;

  try {
    // Cache key stores only the sanitized search URL — NEVER the API key.
    const { data } = await cachedPluginData<{ photos?: Array<Record<string, unknown>> }>(
      cacheRoot,
      `art-pexels-search-${url}`,
      6 * 60 * 60 * 1000,
      () => fetchJson(url, 10_000, { Authorization: key })
    );
    return (data.photos ?? [])
      .map((item) => parsePexelsPhoto(item))
      .filter((x): x is ArtworkRecord => x !== null);
  } catch {
    return [];
  }
}

async function fetchUnsplashPool(
  query: ArtGalleryQueryConfig,
  orientation: "portrait" | "landscape",
  fetchJson: JsonFetcher,
  cacheRoot: string
): Promise<ArtworkRecord[]> {
  const key = query.unsplashAccessKey?.trim();
  if (!key) return [];

  const profile = STYLE_PROFILES[query.stylePreset];
  const term =
    query.searchQuery.trim() ||
    parseArtistList(query.artistQuery)[0] ||
    profile.photoQuery;

  const params = new URLSearchParams({
    query: term,
    content_filter: "high",
    per_page: "20",
  });
  if (query.orientationFilter !== "all") {
    params.set("orientation", orientation);
  }
  const url = `${UNSPLASH_BASE}?${params.toString()}`;

  try {
    // Cache key stores only the sanitized search URL — NEVER the API key.
    const { data } = await cachedPluginData<{ results?: Array<Record<string, unknown>> }>(
      cacheRoot,
      `art-unsplash-search-${url}`,
      6 * 60 * 60 * 1000,
      () =>
        fetchJson(url, 10_000, {
          Authorization: `Client-ID ${key}`,
          "Accept-Version": "v1",
        })
    );
    return (data.results ?? [])
      .map((item) => parseUnsplashPhoto(item))
      .filter((x): x is ArtworkRecord => x !== null);
  } catch {
    return [];
  }
}

function interleavePools(pools: ArtworkRecord[][]): ArtworkRecord[] {
  const out: ArtworkRecord[] = [];
  const seenIds = new Set<string>();
  const maxLen = Math.max(0, ...pools.map((p) => p.length));
  for (let i = 0; i < maxLen; i++) {
    for (const pool of pools) {
      const item = pool[i];
      if (item && !seenIds.has(item.id)) {
        seenIds.add(item.id);
        out.push(item);
      }
    }
  }
  return out;
}

async function querySourcesForPool(
  query: ArtGalleryQueryConfig,
  orientation: "portrait" | "landscape",
  language: AppLanguage,
  fetchJson: JsonFetcher,
  cacheRoot: string,
  rotationCounter = 0
): Promise<ArtworkRecord[]> {
  const source = normalizeArtSource(query.source);
  const collection = resolveCuratedCollection(query.stylePreset);
  const hasPexels = Boolean(query.pexelsApiKey?.trim());
  const hasUnsplash = Boolean(query.unsplashAccessKey?.trim());

  if (source === "curated") {
    return buildCuratedPool(collection, language);
  }

  const tasks: Array<Promise<ArtworkRecord[]>> = [];

  if (source === "curated-plus-live") {
    tasks.push(Promise.resolve(buildCuratedPool(collection, language)));
    tasks.push(fetchOpenversePool(query, orientation, fetchJson, cacheRoot, rotationCounter));
    tasks.push(fetchCmaPool(query, fetchJson, cacheRoot));
    if (hasPexels) tasks.push(fetchPexelsPool(query, orientation, fetchJson, cacheRoot));
    if (hasUnsplash) tasks.push(fetchUnsplashPool(query, orientation, fetchJson, cacheRoot));
  } else if (source === "museums") {
    tasks.push(fetchCmaPool(query, fetchJson, cacheRoot));
    tasks.push(fetchMetPool(query, fetchJson, cacheRoot));
    tasks.push(fetchRijksPool(query, fetchJson, cacheRoot));
    tasks.push(fetchVamPool(query, fetchJson, cacheRoot));
  } else if (source === "openverse") {
    tasks.push(fetchOpenversePool(query, orientation, fetchJson, cacheRoot, rotationCounter));
  } else if (source === "pexels") {
    tasks.push(fetchPexelsPool(query, orientation, fetchJson, cacheRoot));
  } else if (source === "unsplash") {
    tasks.push(fetchUnsplashPool(query, orientation, fetchJson, cacheRoot));
  } else if (source === "cma") {
    tasks.push(fetchCmaPool(query, fetchJson, cacheRoot));
  } else if (source === "met") {
    tasks.push(fetchMetPool(query, fetchJson, cacheRoot));
  } else if (source === "rijksmuseum") {
    tasks.push(fetchRijksPool(query, fetchJson, cacheRoot));
  } else if (source === "vam") {
    tasks.push(fetchVamPool(query, fetchJson, cacheRoot));
  }

  const results = await Promise.allSettled(tasks);
  const pools = results
    .filter((r): r is PromiseFulfilledResult<ArtworkRecord[]> => r.status === "fulfilled")
    .map((r) => r.value);
  return interleavePools(pools);
}

export async function fetchArtworkForConfig(
  config: ArtGalleryQueryConfig,
  options: {
    pluginCacheDir: string;
    orientation: "portrait" | "landscape";
    timezone: string;
    language?: AppLanguage;
    recentIds: string[];
    now?: Date;
    rotationCounter?: number;
    fetchJson?: JsonFetcher;
  }
): Promise<FetchArtworkResult> {
  const now = options.now ?? new Date();
  const language: AppLanguage = options.language ?? "de";
  const source = normalizeArtSource(config.source);
  const normalizedConfig: ArtGalleryQueryConfig = { ...config, source };
  const fetchJson: JsonFetcher =
    options.fetchJson ?? ((url, timeoutMs, headers) => fetchJsonWithTimeout(url, timeoutMs, headers));

  if (source === "unsplash" && !config.unsplashAccessKey?.trim()) {
    return {
      artwork: null,
      fallbackCandidates: [],
      candidateCount: 0,
      nextRecentIds: options.recentIds,
      errorReason: "unsplash-key-missing",
    };
  }
  if (source === "pexels" && !config.pexelsApiKey?.trim()) {
    return {
      artwork: null,
      fallbackCandidates: [],
      candidateCount: 0,
      nextRecentIds: options.recentIds,
      errorReason: "pexels-key-missing",
    };
  }

  const seedSuffix = [
    source,
    normalizedConfig.stylePreset,
    normalizedConfig.artworkType,
    normalizedConfig.epoch,
    normalizedConfig.artistQuery.trim().toLowerCase(),
    normalizedConfig.searchQuery.trim().toLowerCase(),
    String(normalizedConfig.highlightsOnly),
  ].join("|");

  try {
    let pool = await querySourcesForPool(
      normalizedConfig,
      options.orientation,
      language,
      fetchJson,
      options.pluginCacheDir,
      options.rotationCounter ?? 0
    );
    let relaxedNote: string | undefined;

    const isMuseumSource =
      source === "museums" ||
      source === "met" ||
      source === "rijksmuseum" ||
      source === "vam" ||
      source === "cma";

    // Museum relaxation only applies to museum endpoints — never silently swap curated/openverse/pexels/unsplash
    if (pool.length === 0 && isMuseumSource && normalizedConfig.highlightsOnly) {
      pool = await querySourcesForPool(
        { ...normalizedConfig, highlightsOnly: false },
        options.orientation,
        language,
        fetchJson,
        options.pluginCacheDir,
        options.rotationCounter ?? 0
      );
      if (pool.length > 0) relaxedNote = "highlights-relaxed";
    }

    if (
      pool.length === 0 &&
      isMuseumSource &&
      (normalizedConfig.epoch !== "all" || normalizedConfig.artworkType !== "all")
    ) {
      pool = await querySourcesForPool(
        { ...normalizedConfig, highlightsOnly: false, epoch: "all", artworkType: "all" },
        options.orientation,
        language,
        fetchJson,
        options.pluginCacheDir,
        options.rotationCounter ?? 0
      );
      if (pool.length > 0) relaxedNote = "filters-relaxed";
    }

    if (pool.length === 0 && isMuseumSource) {
      const curatedTasks: Array<Promise<ArtworkRecord | null>> = [];
      if (source === "museums" || source === "met" || source === "cma") {
        for (const id of CURATED_MET_CC0_IDS) {
          curatedTasks.push(
            cachedPluginData<Record<string, unknown>>(
              options.pluginCacheDir,
              `art-met-obj-${id}`,
              7 * 24 * 60 * 60 * 1000,
              () => fetchJson(`${MET_BASE}/v1/objects/${id}`, 8_000)
            )
              .then((r) => parseMetObject(r.data, normalizedConfig.searchQuery))
              .catch(() => null)
          );
        }
      }
      if (source === "museums" || source === "rijksmuseum" || curatedTasks.length === 0) {
        for (const uri of RIJKS_CURATED_MASTERPIECES) {
          curatedTasks.push(
            cachedPluginData<Record<string, unknown>>(
              options.pluginCacheDir,
              `art-rijks-obj-${uri}`,
              7 * 24 * 60 * 60 * 1000,
              () => fetchJson(uri, 8_000)
            )
              .then((r) => parseRijksmuseumLinkedArt(uri, r.data, normalizedConfig.searchQuery))
              .catch(() => null)
          );
        }
      }
      const curatedResults = await Promise.all(curatedTasks);
      pool = curatedResults.filter((x): x is ArtworkRecord => x !== null);
      if (pool.length > 0) relaxedNote = "curated-fallback";
    }

    if (pool.length === 0) {
      return {
        artwork: null,
        fallbackCandidates: [],
        candidateCount: 0,
        nextRecentIds: options.recentIds,
        errorReason: `no-candidates:${source}`,
      };
    }

    const selection = filterAndSelectArtwork(pool, {
      orientation: options.orientation,
      orientationFilter: normalizedConfig.orientationFilter,
      selectionMode: normalizedConfig.selectionMode,
      epoch:
        relaxedNote === "filters-relaxed" || relaxedNote === "curated-fallback"
          ? "all"
          : normalizedConfig.epoch,
      stylePreset: relaxedNote === "curated-fallback" ? "modern-curated" : normalizedConfig.stylePreset,
      searchQuery: normalizedConfig.searchQuery,
      artistQuery: relaxedNote === "curated-fallback" ? "" : normalizedConfig.artistQuery,
      recentIds: options.recentIds,
      now,
      timezone: options.timezone,
      seedSuffix,
    });

    return {
      artwork: selection.artwork,
      fallbackCandidates: selection.fallbackCandidates,
      candidateCount: pool.length,
      nextRecentIds: selection.nextRecentIds,
      relaxedNote: relaxedNote ?? selection.relaxedNote,
    };
  } catch (err) {
    return {
      artwork: null,
      fallbackCandidates: [],
      candidateCount: 0,
      nextRecentIds: options.recentIds,
      errorReason: err instanceof Error ? err.message : String(err),
    };
  }
}
