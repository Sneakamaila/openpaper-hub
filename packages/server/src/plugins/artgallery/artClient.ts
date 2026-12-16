import { cachedPluginData, fetchJsonWithTimeout } from "../utils/httpCache.js";

export type ArtSource = "all" | "met" | "rijksmuseum" | "vam";
export type ArtStylePreset =
  | "all"
  | "impressionism"
  | "renaissance"
  | "baroque-dutch"
  | "romanticism"
  | "ukiyo-e"
  | "art-nouveau"
  | "modern-abstract"
  | "portraits"
  | "still-life-botanical"
  | "maritime-nature"
  | "classical-ancient";

export type ArtworkType = "paintings" | "prints-drawings" | "posters-graphic" | "photography" | "all";
export type ArtEpoch = "all" | "before-1500" | "1500-1700" | "1700-1850" | "1850-1910" | "after-1910";
export type ArtOrientationFilter = "prefer-matching" | "only-matching" | "all";
export type ArtSelectionMode = "daily" | "rotate";
export type ArtLayoutStyle = "museum-plaque" | "gallery-full" | "catalog-card" | "artwork-fullbleed";
export type ArtFrameFit = "contain" | "cover";

export interface ArtworkRecord {
  id: string;
  source: "met" | "rijksmuseum" | "vam";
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
  selectionMode: ArtSelectionMode;
}

export interface FetchArtworkResult {
  artwork: ArtworkRecord | null;
  candidateCount: number;
  nextRecentIds: string[];
  relaxedNote?: string;
  errorReason?: string;
}

export type JsonFetcher = <T>(url: string, timeoutMs?: number) => Promise<T>;

export const EPOCH_RANGES: Record<Exclude<ArtEpoch, "all">, { from: number; to: number }> = {
  "before-1500": { from: -3000, to: 1500 },
  "1500-1700": { from: 1500, to: 1700 },
  "1700-1850": { from: 1700, to: 1850 },
  "1850-1910": { from: 1850, to: 1910 },
  "after-1910": { from: 1910, to: 1960 },
};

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
}

export const STYLE_PROFILES: Record<ArtStylePreset, StyleProfile> = {
  all: {
    metQuery: "*",
    metDepartmentId: 11,
    rijksType: "painting",
    vamCategoryId: "THES48917",
    vamObjectType: "Painting",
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
  },
  "baroque-dutch": {
    metQuery: "Dutch",
    metDepartmentId: 11,
    metDefaultMedium: "Paintings",
    metDateRange: { from: 1590, to: 1720 },
    rijksType: "painting",
    rijksCreators: ["Rembrandt", "Johannes Vermeer", "Frans Hals", "Jan Steen", "Jacob van Ruisdael"],
    vamObjectType: "Oil painting",
    vamYearRange: { from: 1600, to: 1725 },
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
  },
  "ukiyo-e": {
    metQuery: "Hokusai OR Hiroshige OR woodblock",
    metDepartmentId: 6,
    rijksType: "print",
    rijksCreators: ["Hokusai", "Hiroshige", "Utamaro"],
    vamQuery: "ukiyo-e",
    vamObjectType: "Woodblock print",
  },
  "art-nouveau": {
    metQuery: "Art Nouveau OR poster OR Jugendstil",
    metDateRange: { from: 1885, to: 1925 },
    rijksType: "print",
    rijksDescription: "poster",
    vamQuery: "Art Nouveau",
    vamObjectType: "Poster",
    vamYearRange: { from: 1885, to: 1925 },
  },
  "modern-abstract": {
    metQuery: "abstract OR cubism OR expressionism",
    metDepartmentId: 21,
    metDateRange: { from: 1900, to: 1945 },
    rijksType: "painting",
    rijksDescription: "abstract",
    vamQuery: "abstract",
    vamYearRange: { from: 1905, to: 1960 },
  },
  portraits: {
    metQuery: "portrait",
    metDepartmentId: 11,
    metDefaultMedium: "Paintings",
    rijksType: "painting",
    rijksDescription: "portrait",
    vamQuery: "portrait",
    vamObjectType: "Oil painting",
  },
  "still-life-botanical": {
    metQuery: "flowers OR still life",
    metDepartmentId: 11,
    metDefaultMedium: "Paintings",
    rijksType: "painting",
    rijksDescription: "still life",
    vamQuery: "botanical flower",
    vamObjectType: "Watercolour",
  },
  "maritime-nature": {
    metQuery: "sea OR marine OR mountain",
    metDepartmentId: 11,
    metDefaultMedium: "Paintings",
    rijksType: "painting",
    rijksDescription: "sea",
    vamQuery: "marine sea ship",
    vamObjectType: "Watercolour",
  },
  "classical-ancient": {
    metQuery: "*",
    metDepartmentId: 13,
    rijksType: "sculpture",
    vamQuery: "classical antiquity sculpture",
    vamYearRange: { from: -2000, to: 600 },
  },
};

/** Live-verified CC0 highlight object IDs used strictly as last-resort resilience fallback. */
export const CURATED_MET_CC0_IDS = [436535, 437879, 436965, 436121, 36483];

export const RIJKS_CURATED_MASTERPIECES = [
  "https://id.rijksmuseum.nl/200108369", // Vermeer - The Milkmaid
  "https://id.rijksmuseum.nl/200106038", // Rembrandt - Landscape with a Stone Bridge
];

const MET_BASE = "https://collectionapi.metmuseum.org/public/collection";
const RIJKS_SEARCH_BASE = "https://data.rijksmuseum.nl/search/collection";
const VAM_BASE = "https://api.vam.ac.uk/v2";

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

function mapArtworkTypeToVamFilter(artworkType: ArtworkType): { kwObjectType?: string; categoryId?: string } {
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

export function parseMetObject(raw: Record<string, unknown>): ArtworkRecord | null {
  if (raw.isPublicDomain !== true) return null;
  const objectID = typeof raw.objectID === "number" ? raw.objectID : Number(raw.objectID);
  if (!Number.isFinite(objectID) || objectID <= 0) return null;

  const title = cleanText(raw.title);
  const imageUrl = cleanText(raw.primaryImageSmall) || cleanText(raw.primaryImage);
  if (!title || !imageUrl) return null;

  const artist = cleanText(raw.artistDisplayName) || cleanText(raw.culture) || "Unknown Master";
  const artistBio = cleanText(raw.artistDisplayBio) || undefined;
  const dateDisplay = cleanText(raw.objectDate) || (raw.objectBeginDate ? String(raw.objectBeginDate) : "");
  const year = parseNumericYear(raw.objectBeginDate ?? raw.objectDate);
  const medium = cleanText(raw.medium) || cleanText(raw.classification) || undefined;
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

  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .map((t) => (t && typeof t === "object" ? cleanText((t as Record<string, unknown>).term) : ""))
        .filter(Boolean)
        .slice(0, 6)
    : undefined;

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
    (l) => l && typeof l === "object" && typeof (l as Record<string, unknown>).id === "string" &&
      String((l as Record<string, unknown>).id).includes(aatSuffix)
  );
}

function pickLocalizedContent(
  entries: Array<Record<string, unknown>>
): string {
  const withText = entries.filter((e) => typeof e.content === "string" && cleanText(e.content).length > 0);
  if (withText.length === 0) return "";
  // Prefer English (300388277), then Dutch (300388256), else first entry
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
  raw: Record<string, unknown>
): ArtworkRecord | null {
  const identifiedBy = Array.isArray(raw.identified_by)
    ? (raw.identified_by.filter((x) => x && typeof x === "object") as Array<Record<string, unknown>>)
    : [];

  const title = pickLocalizedContent(identifiedBy.filter((x) => x.type === "Name"));
  const catalogNumber =
    cleanText(identifiedBy.find((x) => x.type === "Identifier")?.content) ||
    uri.split("/").pop() ||
    "RM";

  // Extract inline IIIF image and Rijksmuseum web URL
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

  // Artist extraction from produced_by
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

  // Date & year
  const timespan =
    producedBy?.timespan && typeof producedBy.timespan === "object"
      ? (producedBy.timespan as Record<string, unknown>)
      : null;
  const dateDisplay = timespan && Array.isArray(timespan.identified_by)
    ? pickLocalizedContent(timespan.identified_by as Array<Record<string, unknown>>)
    : "";
  const year = parseNumericYear(timespan?.begin_of_the_begin ?? dateDisplay);

  // Medium, Dimensions, Description from referred_to_by
  const referred = Array.isArray(raw.referred_to_by)
    ? (raw.referred_to_by.filter((x) => x && typeof x === "object") as Array<Record<string, unknown>>)
    : [];

  const medium =
    pickLocalizedContent(referred.filter((r) => hasClassification(r, "300435429"))) || undefined;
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

  // Dimensions numeric aspect ratio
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
  iiifInfo?: { width?: number; height?: number } | null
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

  const medium =
    cleanText(rec?.materialsAndTechniques) || cleanText(summary.objectType) || undefined;
  const styles = Array.isArray(rec?.styles)
    ? (rec.styles as Array<Record<string, unknown>>)
        .map((s) => cleanText(s?.text))
        .filter(Boolean)
    : [];
  const styleOrDept =
    [styles.join(", "), cleanText(summary.objectType)].filter(Boolean).join(" · ") || undefined;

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

export function matchesOrientation(
  aspectRatio: number | undefined,
  target: "portrait" | "landscape"
): boolean {
  if (!aspectRatio || !Number.isFinite(aspectRatio)) return true;
  if (aspectRatio >= 0.9 && aspectRatio <= 1.1) return true; // nearly square fits either cleanly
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
  nextRecentIds: string[];
  relaxedNote?: string;
} {
  if (candidates.length === 0) {
    return { artwork: null, nextRecentIds: options.recentIds };
  }

  let pool = [...candidates];
  let relaxedNote: string | undefined;

  // Epoch numeric post-filter (or historical era implied by stylePreset when epoch === "all")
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
        a.year === undefined ||
        (a.year >= effectiveYearRange.from && a.year <= effectiveYearRange.to)
    );
    if (inEpoch.length > 0) {
      pool = inEpoch;
    }
  }

  // Artist substring check when artist filter is explicit
  const artists = parseArtistList(options.artistQuery);
  if (artists.length > 0) {
    const matchedArtists = pool.filter((a) => {
      const hay = `${a.artist} ${a.title}`.toLowerCase();
      return artists.some((q) => hay.includes(q.toLowerCase()));
    });
    if (matchedArtists.length > 0) {
      pool = matchedArtists;
    }
  }

  // Orientation filter
  if (options.orientationFilter !== "all") {
    const oriented = pool.filter((a) => matchesOrientation(a.aspectRatio, options.orientation));
    if (oriented.length > 0) {
      pool = oriented;
    } else if (options.orientationFilter === "only-matching") {
      relaxedNote = "orientation-relaxed";
    }
  }

  // Selection mode
  if (options.selectionMode === "daily") {
    const dateKey = getLocalDateKey(options.now, options.timezone);
    const seed = stableHash(`${dateKey}:${options.seedSuffix}:${options.orientation}`);
    const picked = pool[seed % pool.length]!;
    return { artwork: picked, nextRecentIds: options.recentIds, relaxedNote };
  }

  // Rotate mode: anti-repeat deck over pool
  const recentSet = new Set(options.recentIds);
  let unseen = pool.filter((a) => !recentSet.has(a.id));
  let baseRecent = options.recentIds;

  if (unseen.length === 0) {
    // Full cycle finished: reset deck while avoiding immediate repeat of last shown ID
    const lastShown = options.recentIds[options.recentIds.length - 1];
    unseen = pool.length > 1 && lastShown ? pool.filter((a) => a.id !== lastShown) : pool;
    baseRecent = lastShown ? [lastShown] : [];
  }

  const picked = unseen[Math.floor(Math.random() * unseen.length)]!;
  const nextRecentIds = [...baseRecent.filter((id) => id !== picked.id), picked.id].slice(-30);
  return { artwork: picked, nextRecentIds, relaxedNote };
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

  const searchTerms = artists.length > 0 ? artists.slice(0, 3) : [query.searchQuery.trim() || profile.metQuery];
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

  // Deduplicate interleaved object IDs across artists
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
        return parseMetObject(data);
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
      // Spread sampling slightly across Rijksmuseum results instead of always top 4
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
        return parseRijksmuseumLinkedArt(uri, data);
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
        // Fallback within Paintings & Drawings category if exact kw_object_type was empty for artist search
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
      // Prefer records that already have a non-empty primary title when possible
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
          () => fetchJson(`https://framemark.vam.ac.uk/collections/${encodeURIComponent(imgId)}/info.json`, 6_000)
        )
          .then((r) => r.data)
          .catch(() => null),
      ]);
      return parseVamRecord(sum, detail, iiifInfo);
    })
  );

  return resolved.filter((x): x is ArtworkRecord => x !== null);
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
  fetchJson: JsonFetcher,
  cacheRoot: string
): Promise<ArtworkRecord[]> {
  const tasks: Array<Promise<ArtworkRecord[]>> = [];
  if (query.source === "all" || query.source === "met") {
    tasks.push(fetchMetPool(query, fetchJson, cacheRoot));
  }
  if (query.source === "all" || query.source === "rijksmuseum") {
    tasks.push(fetchRijksPool(query, fetchJson, cacheRoot));
  }
  if (query.source === "all" || query.source === "vam") {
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
    recentIds: string[];
    now?: Date;
    fetchJson?: JsonFetcher;
  }
): Promise<FetchArtworkResult> {
  const now = options.now ?? new Date();
  const fetchJson: JsonFetcher =
    options.fetchJson ?? ((url, timeoutMs) => fetchJsonWithTimeout(url, timeoutMs));

  const seedSuffix = [
    config.source,
    config.stylePreset,
    config.artworkType,
    config.epoch,
    config.artistQuery.trim().toLowerCase(),
    config.searchQuery.trim().toLowerCase(),
    String(config.highlightsOnly),
  ].join("|");

  try {
    let pool = await querySourcesForPool(config, fetchJson, options.pluginCacheDir);
    let relaxedNote: string | undefined;

    // Relaxation Step 1: drop highlightsOnly if empty
    if (pool.length === 0 && config.highlightsOnly) {
      pool = await querySourcesForPool(
        { ...config, highlightsOnly: false },
        fetchJson,
        options.pluginCacheDir
      );
      if (pool.length > 0) relaxedNote = "highlights-relaxed";
    }

    // Relaxation Step 2: widen epoch/artworkType while keeping artist/search/style
    if (pool.length === 0 && (config.epoch !== "all" || config.artworkType !== "all")) {
      pool = await querySourcesForPool(
        { ...config, highlightsOnly: false, epoch: "all", artworkType: "all" },
        fetchJson,
        options.pluginCacheDir
      );
      if (pool.length > 0) relaxedNote = "filters-relaxed";
    }

    // Last resort curated CC0 museum fallback if filters/queries yielded zero hits
    if (pool.length === 0) {
      const curatedTasks: Array<Promise<ArtworkRecord | null>> = [];
      if (config.source === "all" || config.source === "met") {
        for (const id of CURATED_MET_CC0_IDS) {
          curatedTasks.push(
            cachedPluginData<Record<string, unknown>>(
              options.pluginCacheDir,
              `art-met-obj-${id}`,
              7 * 24 * 60 * 60 * 1000,
              () => fetchJson(`${MET_BASE}/v1/objects/${id}`, 8_000)
            )
              .then((r) => parseMetObject(r.data))
              .catch(() => null)
          );
        }
      }
      if (config.source === "all" || config.source === "rijksmuseum" || curatedTasks.length === 0) {
        for (const uri of RIJKS_CURATED_MASTERPIECES) {
          curatedTasks.push(
            cachedPluginData<Record<string, unknown>>(
              options.pluginCacheDir,
              `art-rijks-obj-${uri}`,
              7 * 24 * 60 * 60 * 1000,
              () => fetchJson(uri, 8_000)
            )
              .then((r) => parseRijksmuseumLinkedArt(uri, r.data))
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
        candidateCount: 0,
        nextRecentIds: options.recentIds,
        errorReason: "no-candidates",
      };
    }

    const selection = filterAndSelectArtwork(pool, {
      orientation: options.orientation,
      orientationFilter: config.orientationFilter,
      selectionMode: config.selectionMode,
      epoch: relaxedNote === "filters-relaxed" || relaxedNote === "curated-fallback" ? "all" : config.epoch,
      stylePreset: relaxedNote === "curated-fallback" ? "all" : config.stylePreset,
      searchQuery: config.searchQuery,
      artistQuery: relaxedNote === "curated-fallback" ? "" : config.artistQuery,
      recentIds: options.recentIds,
      now,
      timezone: options.timezone,
      seedSuffix,
    });

    return {
      artwork: selection.artwork,
      candidateCount: pool.length,
      nextRecentIds: selection.nextRecentIds,
      relaxedNote: relaxedNote ?? selection.relaxedNote,
    };
  } catch (err) {
    return {
      artwork: null,
      candidateCount: 0,
      nextRecentIds: options.recentIds,
      errorReason: err instanceof Error ? err.message : String(err),
    };
  }
}
