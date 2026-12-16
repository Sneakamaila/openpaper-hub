import { APP_VERSION } from "@openpaper/shared";
import { fetchJsonWithTimeout } from "../utils/httpCache.js";

export type PlexShowcaseMode = "now-playing-or-recent" | "recently-added" | "random-library";
export type PlexMediaTypeFilter = "all" | "movie" | "show";

export interface PlexMediaItem {
  ratingKey: string;
  type: "movie" | "episode" | "show";
  title: string;
  grandparentTitle?: string;
  parentIndex?: number;
  index?: number;
  year?: number;
  tagline?: string;
  summary?: string;
  genres: string[];
  durationMs?: number;
  viewOffsetMs?: number;
  rating?: number;
  audienceRating?: number;
  contentRating?: string;
  studio?: string;
  thumbPath?: string;
  videoResolution?: string;
  audioBadge?: string;
  playerTitle?: string;
  userTitle?: string;
  state?: "playing" | "paused" | "buffering";
  isNowPlaying: boolean;
}

export interface PlexShowcaseResult {
  item: PlexMediaItem | null;
  nextCursor: number;
  totalCandidates: number;
  sourceLabel: "now-playing" | "recently-added" | "library";
}

export function normalizePlexBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export function buildPlexHeaders(token: string): Record<string, string> {
  return {
    "X-Plex-Token": token.trim(),
    Accept: "application/json",
    "X-Plex-Product": "OpenPaper Hub",
    "X-Plex-Version": APP_VERSION,
    "X-Plex-Client-Identifier": "openpaper-hub-server",
  };
}

function formatResolutionLabel(raw: unknown): string | undefined {
  if (typeof raw !== "string" && typeof raw !== "number") return undefined;
  const s = String(raw).trim().toLowerCase();
  if (!s) return undefined;
  if (s === "4k" || s === "2160" || s === "2160p") return "4K UHD";
  if (s === "1080" || s === "1080p") return "1080p";
  if (s === "720" || s === "720p") return "720p";
  if (s === "sd" || s === "480" || s === "576") return "SD";
  return s.toUpperCase();
}

function formatAudioLabel(codec: unknown, channels: unknown): string | undefined {
  const ch = typeof channels === "number" ? channels : Number(channels);
  const chStr =
    ch >= 8 ? "7.1" : ch >= 6 ? "5.1" : ch === 2 ? "2.0" : Number.isFinite(ch) && ch > 0 ? `${ch}ch` : "";
  const c = typeof codec === "string" ? codec.trim().toLowerCase() : "";
  const codecMap: Record<string, string> = {
    truehd: "TrueHD",
    eac3: "DD+",
    ac3: "Dolby",
    dts: "DTS",
    dca: "DTS",
    aac: "AAC",
    flac: "FLAC",
  };
  const mapped = codecMap[c] ?? (c ? c.toUpperCase() : "");
  if (mapped && chStr) return `${mapped} ${chStr}`;
  return mapped || chStr || undefined;
}

export function parsePlexContainerItems(raw: unknown, isSession: boolean): PlexMediaItem[] {
  const mc = (raw as { MediaContainer?: { Metadata?: unknown[] } } | null)?.MediaContainer;
  const metaList = Array.isArray(mc?.Metadata) ? mc.Metadata : [];
  const items: PlexMediaItem[] = [];

  for (const entry of metaList) {
    if (!entry || typeof entry !== "object") continue;
    const m = entry as Record<string, unknown>;
    const rawType = typeof m.type === "string" ? m.type : "";
    if (rawType !== "movie" && rawType !== "episode" && rawType !== "show") {
      continue;
    }

    const mediaArr = Array.isArray(m.Media) ? (m.Media as Array<Record<string, unknown>>) : [];
    const firstMedia = mediaArr[0];
    const genresArr = Array.isArray(m.Genre) ? (m.Genre as Array<{ tag?: unknown }>) : [];
    const genres = genresArr
      .map((g) => (typeof g?.tag === "string" ? g.tag.trim() : ""))
      .filter(Boolean)
      .slice(0, 3);

    const player =
      m.Player && typeof m.Player === "object" ? (m.Player as Record<string, unknown>) : undefined;
    const user =
      m.User && typeof m.User === "object" ? (m.User as Record<string, unknown>) : undefined;

    // Prefer series poster (grandparentThumb) over wide screenshot for TV episodes
    const thumbCandidates =
      rawType === "episode"
        ? [m.grandparentThumb, m.parentThumb, m.thumb]
        : [m.thumb, m.parentThumb, m.grandparentThumb];
    const thumbPath = thumbCandidates.find(
      (t): t is string => typeof t === "string" && t.trim().length > 0
    );

    const rawState = typeof player?.state === "string" ? player.state.toLowerCase() : undefined;
    const state =
      rawState === "playing" || rawState === "paused" || rawState === "buffering"
        ? rawState
        : isSession
          ? "playing"
          : undefined;

    const audienceRating =
      typeof m.audienceRating === "number" && m.audienceRating > 0
        ? Math.round(m.audienceRating * 10) / 10
        : undefined;
    const rating =
      typeof m.rating === "number" && m.rating > 0
        ? Math.round(m.rating * 10) / 10
        : undefined;

    items.push({
      ratingKey: String(m.ratingKey ?? m.key ?? Math.random()),
      type: rawType,
      title: typeof m.title === "string" && m.title.trim() ? m.title.trim() : "Untitled",
      grandparentTitle:
        typeof m.grandparentTitle === "string" && m.grandparentTitle.trim()
          ? m.grandparentTitle.trim()
          : undefined,
      parentIndex: typeof m.parentIndex === "number" ? m.parentIndex : undefined,
      index: typeof m.index === "number" ? m.index : undefined,
      year: typeof m.year === "number" ? m.year : undefined,
      tagline:
        typeof m.tagline === "string" && m.tagline.trim() ? m.tagline.trim() : undefined,
      summary:
        typeof m.summary === "string" && m.summary.trim() ? m.summary.trim() : undefined,
      genres,
      durationMs: typeof m.duration === "number" && m.duration > 0 ? m.duration : undefined,
      viewOffsetMs:
        typeof m.viewOffset === "number" && m.viewOffset >= 0 ? m.viewOffset : undefined,
      rating,
      audienceRating,
      contentRating:
        typeof m.contentRating === "string" && m.contentRating.trim()
          ? m.contentRating.trim()
          : undefined,
      studio: typeof m.studio === "string" && m.studio.trim() ? m.studio.trim() : undefined,
      thumbPath,
      videoResolution: formatResolutionLabel(firstMedia?.videoResolution),
      audioBadge: formatAudioLabel(firstMedia?.audioCodec, firstMedia?.audioChannels),
      playerTitle:
        typeof player?.title === "string" && player.title.trim() ? player.title.trim() : undefined,
      userTitle:
        typeof user?.title === "string" && user.title.trim() ? user.title.trim() : undefined,
      state,
      isNowPlaying: isSession,
    });
  }

  return items;
}

function matchesMediaType(item: PlexMediaItem, filter: PlexMediaTypeFilter): boolean {
  if (filter === "all") return true;
  if (filter === "movie") return item.type === "movie";
  return item.type === "show" || item.type === "episode";
}

export function buildPlexPosterUrl(
  serverUrl: string,
  thumbPath: string,
  width: number,
  height: number
): string {
  const base = normalizePlexBaseUrl(serverUrl);
  const cleanThumb = thumbPath.startsWith("/") ? thumbPath : `/${thumbPath}`;
  return `${base}/photo/:/transcode?width=${Math.round(width)}&height=${Math.round(
    height
  )}&minSize=1&upscale=1&url=${encodeURIComponent(cleanThumb)}`;
}

interface PlexDirectoryEntry {
  key?: unknown;
  title?: unknown;
  type?: unknown;
}

export async function fetchPlexShowcaseItem(opts: {
  serverUrl: string;
  token: string;
  mode: PlexShowcaseMode;
  mediaType: PlexMediaTypeFilter;
  librarySection?: string;
  unwatchedOnly?: boolean;
  cursor?: number;
  lastRatingKey?: string;
  timeoutMs?: number;
}): Promise<PlexShowcaseResult> {
  const base = normalizePlexBaseUrl(opts.serverUrl);
  const headers = buildPlexHeaders(opts.token);
  const timeoutMs = opts.timeoutMs ?? 8000;
  const cursor = typeof opts.cursor === "number" && opts.cursor >= 0 ? opts.cursor : 0;

  // 1. Check live sessions first if configured
  if (opts.mode === "now-playing-or-recent") {
    const sessionsRaw = await fetchJsonWithTimeout<unknown>(
      `${base}/status/sessions`,
      timeoutMs,
      headers
    );
    const sessions = parsePlexContainerItems(sessionsRaw, true).filter((it) =>
      matchesMediaType(it, opts.mediaType)
    );
    if (sessions.length > 0) {
      const playingFirst =
        sessions.find((s) => s.state === "playing") ?? sessions[0]!;
      return {
        item: playingFirst,
        nextCursor: cursor,
        totalCandidates: sessions.length,
        sourceLabel: "now-playing",
      };
    }
  }

  // 2. Random pick from matching library sections
  if (opts.mode === "random-library") {
    const sectionsRaw = await fetchJsonWithTimeout<{
      MediaContainer?: { Directory?: PlexDirectoryEntry[] };
    }>(`${base}/library/sections`, timeoutMs, headers);
    const dirs = Array.isArray(sectionsRaw?.MediaContainer?.Directory)
      ? sectionsRaw.MediaContainer!.Directory!
      : [];

    const sectionFilter = opts.librarySection?.trim().toLowerCase() ?? "";
    const eligible = dirs.filter((d) => {
      const type = typeof d.type === "string" ? d.type : "";
      if (type !== "movie" && type !== "show") return false;
      if (opts.mediaType === "movie" && type !== "movie") return false;
      if (opts.mediaType === "show" && type !== "show") return false;
      if (sectionFilter) {
        const title = typeof d.title === "string" ? d.title.toLowerCase() : "";
        return title.includes(sectionFilter) || String(d.key ?? "") === sectionFilter;
      }
      return true;
    });

    const pool: PlexMediaItem[] = [];
    for (const sec of eligible.slice(0, 4)) {
      const key = String(sec.key ?? "");
      if (!key) continue;
      const unwatchedParam = opts.unwatchedOnly ? "&unwatched=1" : "";
      const secRaw = await fetchJsonWithTimeout<unknown>(
        `${base}/library/sections/${encodeURIComponent(
          key
        )}/all?X-Plex-Container-Start=0&X-Plex-Container-Size=150${unwatchedParam}`,
        timeoutMs,
        headers
      );
      pool.push(...parsePlexContainerItems(secRaw, false));
    }

    const withPosters = pool.filter((p) => Boolean(p.thumbPath));
    const finalPool = withPosters.length > 0 ? withPosters : pool;
    if (finalPool.length === 0) {
      return { item: null, nextCursor: 0, totalCandidates: 0, sourceLabel: "library" };
    }
    const filteredNoRepeat =
      finalPool.length > 1 && opts.lastRatingKey
        ? finalPool.filter((p) => p.ratingKey !== opts.lastRatingKey)
        : finalPool;
    const chosen =
      filteredNoRepeat[Math.floor(Math.random() * filteredNoRepeat.length)]!;
    return {
      item: chosen,
      nextCursor: cursor + 1,
      totalCandidates: finalPool.length,
      sourceLabel: "library",
    };
  }

  // 3. Recently added (default fallback for idle home cinema)
  const recentRaw = await fetchJsonWithTimeout<unknown>(
    `${base}/library/recentlyAdded?X-Plex-Container-Start=0&X-Plex-Container-Size=24`,
    timeoutMs,
    headers
  );
  let recentItems = parsePlexContainerItems(recentRaw, false).filter((it) =>
    matchesMediaType(it, opts.mediaType)
  );
  if (opts.unwatchedOnly) {
    recentItems = recentItems.filter((it) => (it.viewOffsetMs ?? 0) === 0);
  }
  const withPosters = recentItems.filter((it) => Boolean(it.thumbPath));
  const candidates = withPosters.length > 0 ? withPosters : recentItems;
  if (candidates.length === 0) {
    return { item: null, nextCursor: 0, totalCandidates: 0, sourceLabel: "recently-added" };
  }

  const idx = cursor % candidates.length;
  return {
    item: candidates[idx]!,
    nextCursor: (idx + 1) % candidates.length,
    totalCandidates: candidates.length,
    sourceLabel: "recently-added",
  };
}
