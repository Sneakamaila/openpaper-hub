import { z } from "zod";
import type { OpenPaperPlugin } from "../types.js";
import { escapeHtml, truncateProse, truncateText } from "../utils/htmlHelpers.js";
import { fetchImageAsDataUri } from "../utils/imageEmbed.js";
import {
  buildPlexHeaders,
  buildPlexPosterUrl,
  fetchPlexShowcaseItem,
  normalizePlexBaseUrl,
  type PlexMediaItem,
} from "./plexClient.js";

export const PlexConfigSchema = z.object({
  serverUrl: z.string().default("http://192.168.1.100:32400"),
  plexToken: z.string().default(""),
  mode: z
    .enum(["now-playing-or-recent", "recently-added", "random-library"])
    .default("now-playing-or-recent"),
  mediaType: z.enum(["all", "movie", "show"]).default("all"),
  librarySection: z.string().default(""),
  layoutStyle: z
    .enum(["cinema-marquee", "gallery-poster", "poster-fullbleed"])
    .default("cinema-marquee"),
  unwatchedOnly: z.boolean().default(false),
  showRating: z.boolean().default(true),
  showTagline: z.boolean().default(true),
  showViewerInfo: z.boolean().default(false),
});

export type PlexConfig = z.infer<typeof PlexConfigSchema>;

function formatRuntime(ms: number | undefined, isEn: boolean): string | null {
  if (!ms || ms <= 0) return null;
  const totalMin = Math.max(1, Math.round(ms / 60_000));
  if (totalMin < 60) return `${totalMin} ${isEn ? "min" : "Min."}`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h} ${isEn ? "h" : "Std."} ${m} ${isEn ? "m" : "Min."}` : `${h} ${isEn ? "h" : "Std."}`;
}

function renderStatusCard(opts: {
  width: number;
  height: number;
  lang: "de" | "en";
  badge: string;
  headline: string;
  body: string;
  hint: string;
  isError?: boolean;
}): string {
  const isSmall = Math.min(opts.width, opts.height) <= 500;
  const pad = isSmall ? 20 : 56;
  return `<!DOCTYPE html>
<html lang="${opts.lang}">
<head>
<meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${opts.width}px;
    height: ${opts.height}px;
    background: #FFFFFF;
    color: #000000;
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    overflow: hidden;
  }
  .wrap {
    width: 100%;
    height: 100%;
    padding: ${pad}px;
  }
  .card {
    width: 100%;
    height: 100%;
    border: ${isSmall ? 3 : 5}px solid #000000;
    padding: ${isSmall ? 20 : 48}px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .top-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: ${opts.isError ? "#FF0000" : "#000000"};
    color: #FFFFFF;
    padding: ${isSmall ? "8px 12px" : "14px 22px"};
    font-size: ${isSmall ? 12 : 18}px;
    font-weight: 900;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }
  .center {
    display: flex;
    flex-direction: column;
    gap: ${isSmall ? 10 : 20}px;
  }
  h1 {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 26 : 52}px;
    line-height: 1.08;
    font-weight: 900;
  }
  p {
    font-size: ${isSmall ? 14 : 23}px;
    line-height: 1.45;
  }
  .hint {
    background: #FFFF00;
    color: #000000;
    border: 2px solid #000000;
    padding: ${isSmall ? "10px 12px" : "16px 22px"};
    font-size: ${isSmall ? 12 : 19}px;
    font-weight: 700;
    line-height: 1.4;
  }
</style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="top-bar">
        <span>${escapeHtml(opts.badge)}</span>
        <span>PLEX MEDIA SERVER</span>
      </div>
      <div class="center">
        <h1>${escapeHtml(opts.headline)}</h1>
        <p>${escapeHtml(opts.body)}</p>
      </div>
      <div class="hint">${escapeHtml(opts.hint)}</div>
    </div>
  </div>
</body>
</html>`;
}

function buildActivePlexHtml(params: {
  width: number;
  height: number;
  lang: "de" | "en";
  item: PlexMediaItem;
  sourceLabel: "now-playing" | "recently-added" | "library";
  posterUri: string | null;
  layoutStyle: "cinema-marquee" | "gallery-poster" | "poster-fullbleed";
  showRating: boolean;
  showTagline: boolean;
  showViewerInfo: boolean;
}): string {
  const { width, height, lang, item, sourceLabel, posterUri, layoutStyle } = params;
  const isEn = lang === "en";
  const isLandscape = width > height;
  const isSmall = Math.min(width, height) <= 500;
  const pad = isSmall ? 18 : 42;

  const isPlaying = item.isNowPlaying;
  const isPaused = isPlaying && item.state === "paused";
  const marqueeBg = isPlaying ? "#FF0000" : "#000000";
  const marqueeTitle = isPlaying
    ? isPaused
      ? isEn
        ? "PAUSED IN CINEMA"
        : "HEIMKINO PAUSIERT"
      : isEn
        ? "NOW SHOWING"
        : "LÄUFT GERADE"
    : sourceLabel === "recently-added"
      ? isEn
        ? "RECENTLY ADDED"
        : "NEU IM HEIMKINO"
      : isEn
        ? "FEATURE PRESENTATION"
        : "HEIMKINO-TIPP";

  const qualityBits = [item.videoResolution, item.audioBadge].filter(Boolean);
  const rightPill = qualityBits.join(" · ") || (item.year ? String(item.year) : "PLEX");

  const isEpisode = item.type === "episode" && item.grandparentTitle;
  const displayHeadline = isEpisode ? item.grandparentTitle! : item.title;
  const episodeCode =
    isEpisode && item.parentIndex !== undefined && item.index !== undefined
      ? `S${String(item.parentIndex).padStart(2, "0")} · E${String(item.index).padStart(
          2,
          "0"
        )} — ${item.title}`
      : isEpisode
        ? item.title
        : null;

  const scoreValue = item.audienceRating ?? item.rating;
  const runtimeStr = formatRuntime(item.durationMs, isEn);
  const progressPct =
    isPlaying && item.durationMs && item.viewOffsetMs !== undefined
      ? Math.max(2, Math.min(100, Math.round((item.viewOffsetMs / item.durationMs) * 100)))
      : null;

  const metaParts: string[] = [];
  if (item.year && !isEpisode) metaParts.push(String(item.year));
  if (item.contentRating) metaParts.push(item.contentRating);
  if (runtimeStr) metaParts.push(runtimeStr);
  if (item.genres.length > 0) metaParts.push(item.genres.slice(0, isSmall ? 2 : 3).join(" · "));

  const viewerText =
    params.showViewerInfo && isPlaying && (item.playerTitle || item.userTitle)
      ? [item.playerTitle, item.userTitle].filter(Boolean).join(" · ")
      : null;

  const storyText = params.showTagline
    ? item.tagline || (item.summary ? truncateProse(item.summary, isSmall ? 120 : isLandscape ? 260 : 240) : "")
    : "";

  if (layoutStyle === "poster-fullbleed") {
    return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    background: #000000;
    color: #FFFFFF;
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    overflow: hidden;
  }
  .fullbleed-poster {
    width: 100%;
    height: 100%;
    display: block;
    object-fit: cover;
    object-position: ${isLandscape ? "center 25%" : "center"};
  }
  .fullbleed-fallback {
    width: 100%;
    height: 100%;
    background: #FFFFFF;
    color: #000000;
    border: ${isSmall ? 6 : 12}px solid #000000;
    padding: ${isSmall ? 24 : 64}px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    text-align: center;
    gap: ${isSmall ? 12 : 24}px;
  }
  .fullbleed-fallback h1 {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 34 : 68}px;
    font-weight: 900;
    line-height: 1.06;
  }
  .fullbleed-fallback-sub {
    font-size: ${isSmall ? 16 : 28}px;
    font-weight: 700;
    color: #0000FF;
  }
</style>
</head>
<body>
  ${
    posterUri
      ? `<img class="fullbleed-poster" src="${posterUri}" alt="${escapeHtml(displayHeadline)}"/>`
      : `<div class="fullbleed-fallback">
          <h1>${escapeHtml(displayHeadline)}</h1>
          <div class="fullbleed-fallback-sub">${escapeHtml(
            [item.year ? String(item.year) : null, item.studio || "Plex Media Server"]
              .filter(Boolean)
              .join(" · ")
          )}</div>
        </div>`
  }
</body>
</html>`;
  }

  if (layoutStyle === "gallery-poster" && !isSmall) {
    return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    background: #FFFFFF;
    color: #000000;
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    overflow: hidden;
  }
  .page {
    width: 100%;
    height: 100%;
    padding: ${pad}px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 22px;
  }
  .poster-stage {
    flex: 1;
    min-height: 0;
    border: 4px solid #000000;
    padding: 10px;
    background: #FFFFFF;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  .poster-stage img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }
  .no-poster {
    width: 100%;
    height: 100%;
    border: 2px dashed #000000;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: 46px;
    font-weight: 900;
    text-align: center;
    padding: 40px;
  }
  .plaque {
    border-top: 4px solid #000000;
    padding-top: 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
  }
  .plaque-left { min-width: 0; flex: 1; }
  .plaque-title {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: 42px;
    font-weight: 900;
    line-height: 1.06;
  }
  .plaque-sub {
    margin-top: 6px;
    font-size: 20px;
    font-weight: 700;
  }
  .badges {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-shrink: 0;
  }
  .badge-live {
    background: #FF0000;
    color: #FFFFFF;
    padding: 8px 14px;
    font-size: 17px;
    font-weight: 900;
    letter-spacing: 0.08em;
  }
  .badge-rating {
    background: #FFFF00;
    color: #000000;
    border: 2px solid #000000;
    padding: 6px 14px;
    font-size: 20px;
    font-weight: 900;
  }
</style>
</head>
<body>
  <div class="page">
    <div class="poster-stage">
      ${
        posterUri
          ? `<img src="${posterUri}" alt="${escapeHtml(displayHeadline)}"/>`
          : `<div class="no-poster">${escapeHtml(displayHeadline)}</div>`
      }
    </div>
    <div class="plaque">
      <div class="plaque-left">
        <div class="plaque-title">${escapeHtml(truncateText(displayHeadline, 54))}</div>
        <div class="plaque-sub">${escapeHtml(
          episodeCode || metaParts.join(" · ") || rightPill
        )}</div>
      </div>
      <div class="badges">
        ${isPlaying ? `<span class="badge-live">${escapeHtml(marqueeTitle)}</span>` : ""}
        ${
          params.showRating && scoreValue
            ? `<span class="badge-rating">★ ${scoreValue.toFixed(1)}</span>`
            : ""
        }
      </div>
    </div>
  </div>
</body>
</html>`;
  }

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    background: #FFFFFF;
    color: #000000;
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    overflow: hidden;
  }
  .page {
    width: 100%;
    height: 100%;
    padding: ${pad}px;
    display: flex;
    flex-direction: column;
    gap: ${isSmall ? 12 : 24}px;
  }
  .marquee {
    background: ${marqueeBg};
    color: #FFFFFF;
    padding: ${isSmall ? "7px 12px" : "13px 22px"};
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-shrink: 0;
  }
  .marquee-left {
    font-size: ${isSmall ? 12 : 20}px;
    font-weight: 900;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }
  .marquee-right {
    border: 2px solid #FFFFFF;
    padding: ${isSmall ? "2px 7px" : "4px 12px"};
    font-size: ${isSmall ? 11 : 17}px;
    font-weight: 800;
    white-space: nowrap;
  }
  .body-grid {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: ${
      isSmall
        ? isLandscape
          ? "220px 1fr"
          : "1fr"
        : isLandscape
          ? "620px 1fr"
          : "1fr"
    };
    grid-template-rows: ${
      !isLandscape ? (isSmall ? "420px 1fr" : "860px 1fr") : "1fr"
    };
    gap: ${isSmall ? 14 : 30}px;
    align-items: stretch;
  }
  .poster-box {
    border: ${isSmall ? 3 : 4}px solid #000000;
    padding: ${isSmall ? 4 : 8}px;
    background: #FFFFFF;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  .poster-box img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }
  .poster-fallback {
    width: 100%;
    height: 100%;
    border: 2px solid #000000;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 20px;
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 22 : 42}px;
    font-weight: 900;
  }
  .details {
    min-height: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: ${isSmall ? 8 : 16}px;
  }
  .title-area {
    display: flex;
    flex-direction: column;
    gap: ${isSmall ? 6 : 10}px;
  }
  .pill-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: ${isSmall ? 6 : 10}px;
  }
  .rating-pill {
    background: #FFFF00;
    color: #000000;
    border: 2px solid #000000;
    padding: ${isSmall ? "2px 8px" : "4px 12px"};
    font-size: ${isSmall ? 12 : 19}px;
    font-weight: 900;
  }
  .meta-line {
    font-size: ${isSmall ? 12 : 20}px;
    font-weight: 700;
  }
  h1 {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 26 : isLandscape ? 54 : 50}px;
    line-height: 1.04;
    font-weight: 900;
  }
  .episode-sub {
    font-size: ${isSmall ? 14 : 24}px;
    font-weight: 800;
    color: #0000FF;
  }
  .story {
    font-size: ${isSmall ? 13 : isLandscape ? 23 : 22}px;
    line-height: 1.4;
    border-top: 2px solid #000000;
    padding-top: ${isSmall ? 8 : 14}px;
  }
  .progress-card {
    border: 3px solid #000000;
    padding: ${isSmall ? "8px 10px" : "14px 18px"};
    display: flex;
    flex-direction: column;
    gap: 8px;
    background: #FFFFFF;
  }
  .progress-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: ${isSmall ? 11 : 18}px;
    font-weight: 800;
  }
  .progress-track {
    width: 100%;
    height: ${isSmall ? 10 : 14}px;
    border: 2px solid #000000;
    background: #FFFFFF;
  }
  .progress-fill {
    height: 100%;
    background: #FF0000;
  }
  .footer-meta {
    font-size: ${isSmall ? 11 : 17}px;
    font-weight: 700;
    border-top: 2px solid #000000;
    padding-top: ${isSmall ? 6 : 10}px;
    display: flex;
    justify-content: space-between;
    gap: 10px;
  }
</style>
</head>
<body>
  <div class="page">
    <div class="marquee">
      <span class="marquee-left">${isPlaying ? "● " : ""}${escapeHtml(marqueeTitle)}</span>
      <span class="marquee-right">${escapeHtml(rightPill)}</span>
    </div>

    <div class="body-grid">
      <div class="poster-box">
        ${
          posterUri
            ? `<img src="${posterUri}" alt="${escapeHtml(displayHeadline)}"/>`
            : `<div class="poster-fallback">${escapeHtml(displayHeadline)}</div>`
        }
      </div>

      <div class="details">
        <div class="title-area">
          <div class="pill-row">
            ${
              params.showRating && scoreValue
                ? `<span class="rating-pill">★ ${scoreValue.toFixed(1)}</span>`
                : ""
            }
            ${
              metaParts.length > 0
                ? `<span class="meta-line">${escapeHtml(metaParts.join(" · "))}</span>`
                : ""
            }
          </div>

          <h1>${escapeHtml(truncateText(displayHeadline, isSmall ? 46 : 70))}</h1>
          ${
            episodeCode
              ? `<div class="episode-sub">${escapeHtml(truncateText(episodeCode, isSmall ? 48 : 80))}</div>`
              : ""
          }
          ${storyText ? `<p class="story">${escapeHtml(storyText)}</p>` : ""}
        </div>

        ${
          progressPct !== null
            ? `<div class="progress-card">
                <div class="progress-head">
                  <span>${escapeHtml(
                    viewerText ||
                      (isEn ? "Playback Progress" : "Wiedergabefortschritt")
                  )}</span>
                  <span>${progressPct}%</span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${progressPct}%"></div>
                </div>
              </div>`
            : `<div class="footer-meta">
                <span>${escapeHtml(item.studio || "Plex Media Server")}</span>
                <span>${escapeHtml(
                  isEpisode
                    ? isEn
                      ? "Series"
                      : "Serie"
                    : isEn
                      ? "Feature Film"
                      : "Spielfilm"
                )}</span>
              </div>`
        }
      </div>
    </div>
  </div>
</body>
</html>`;
}

export const plexPlugin: OpenPaperPlugin<PlexConfig> = {
  manifest: {
    id: "plex",
    name: "Plex Heimkino & Filmposter",
    description:
      "Zeigt live den aktuell laufenden Film bzw. die Serie (‚Läuft gerade‘) oder frische Filmposter direkt aus deinem Plex Media Server.",
    category: "entertainment",
    icon: "Film",
    recommendedPreset: "editorial-hybrid",
    supportsSync: false,
    groups: [
      { id: "connection", label: "Plex Verbindung" },
      { id: "content", label: "Inhaltsauswahl" },
      { id: "display", label: "Darstellung & Details" },
    ],
    fields: [
      {
        key: "serverUrl",
        label: "Plex Server-Adresse",
        type: "text",
        group: "connection",
        width: "half",
        placeholder: "http://192.168.1.100:32400",
        defaultValue: "http://192.168.1.100:32400",
      },
      {
        key: "plexToken",
        label: "Plex-Token (verschlüsselt)",
        type: "secret",
        group: "connection",
        width: "half",
        placeholder: "X-Plex-Token einfügen",
        description:
          "Dein persönlicher X-Plex-Token für den Zugriff im Heimnetz (wird verschlüsselt gespeichert).",
      },
      {
        key: "mode",
        label: "Anzeige-Modus",
        type: "select",
        group: "content",
        width: "half",
        defaultValue: "now-playing-or-recent",
        options: [
          {
            value: "now-playing-or-recent",
            label: "Läuft gerade bevorzugt (sonst Neuzugänge)",
          },
          { value: "recently-added", label: "Neuzugänge rotierend zeigen" },
          { value: "random-library", label: "Zufälliges Poster aus der Mediathek" },
        ],
      },
      {
        key: "mediaType",
        label: "Medienart",
        type: "select",
        group: "content",
        width: "half",
        defaultValue: "all",
        options: [
          { value: "all", label: "Filme & Serien" },
          { value: "movie", label: "Nur Filme" },
          { value: "show", label: "Nur Serien" },
        ],
      },
      {
        key: "librarySection",
        label: "Mediathek-Filter (optional)",
        type: "text",
        group: "content",
        width: "full",
        placeholder: "z. B. Filme oder 4K (leer = alle)",
        defaultValue: "",
      },
      {
        key: "unwatchedOnly",
        label: "Nur ungesehene Titel anzeigen",
        type: "boolean",
        group: "content",
        width: "full",
        defaultValue: false,
      },
      {
        key: "layoutStyle",
        label: "Poster-Stil",
        type: "select",
        group: "display",
        width: "full",
        defaultValue: "cinema-marquee",
        options: [
          { value: "cinema-marquee", label: "Kino-Schaukasten (Poster + Infos)" },
          { value: "gallery-poster", label: "Großes Filmplakat + schmale Plakette" },
          { value: "poster-fullbleed", label: "Pures Filmplakat (Randlos)" },
        ],
      },
      {
        key: "showRating",
        label: "Bewertung (★) einblenden",
        type: "boolean",
        group: "display",
        width: "half",
        visibleWhen: [{ field: "layoutStyle", notEquals: "poster-fullbleed" }],
        defaultValue: true,
      },
      {
        key: "showTagline",
        label: "Kurzbeschreibung / Tagline anzeigen",
        type: "boolean",
        group: "display",
        width: "half",
        visibleWhen: [{ field: "layoutStyle", equals: "cinema-marquee" }],
        defaultValue: true,
      },
      {
        key: "showViewerInfo",
        label: "Wiedergabegerät & Nutzername einblenden",
        type: "boolean",
        group: "display",
        width: "full",
        visibleWhen: [
          { field: "layoutStyle", equals: "cinema-marquee" },
          { field: "mode", equals: "now-playing-or-recent" },
        ],
        defaultValue: false,
      },
    ],
  },
  configSchema: PlexConfigSchema,
  defaultConfig: PlexConfigSchema.parse({}),

  async render(ctx) {
    const lang = ctx.language;
    const isEn = lang === "en";
    const cfg = ctx.config;

    const cleanUrl = normalizePlexBaseUrl(cfg.serverUrl);
    const cleanToken = cfg.plexToken.trim();

    if (!cleanUrl || !cleanToken) {
      return {
        kind: "html",
        html: renderStatusCard({
          width: ctx.logicalWidth,
          height: ctx.logicalHeight,
          lang,
          badge: isEn ? "SETUP REQUIRED" : "EINRICHTUNG ERFORDERLICH",
          headline: isEn ? "Connect Your Plex Server" : "Plex Server verbinden",
          body: isEn
            ? "Enter your Plex Media Server address and X-Plex-Token in Screens & Studio to showcase Now Showing streams and movie posters."
            : "Trage unter „Anzeigen & Studio“ deine Plex-Server-Adresse (z. B. http://192.168.1.100:32400) und deinen Plex-Token ein.",
          hint: isEn
            ? "Tip: Find your X-Plex-Token in Plex Web → Item Details (⋮) → Get Info → View XML."
            : "Tipp: Den Plex-Token findest du in Plex Web → Film öffnen → ⋮ → Informationen → XML anzeigen (X-Plex-Token=...).",
        }),
        meta: { configured: false },
      };
    }

    try {
      const prevCursor = typeof ctx.state.cursor === "number" ? ctx.state.cursor : 0;
      const lastKey =
        typeof ctx.state.lastRatingKey === "string" ? ctx.state.lastRatingKey : undefined;

      const showcase = await fetchPlexShowcaseItem({
        serverUrl: cleanUrl,
        token: cleanToken,
        mode: cfg.mode,
        mediaType: cfg.mediaType,
        librarySection: cfg.librarySection,
        unwatchedOnly: cfg.unwatchedOnly,
        cursor: prevCursor,
        lastRatingKey: lastKey,
      });

      if (!showcase.item) {
        return {
          kind: "html",
          html: renderStatusCard({
            width: ctx.logicalWidth,
            height: ctx.logicalHeight,
            lang,
            badge: isEn ? "EMPTY LIBRARY" : "KEINE TREFFER",
            headline: isEn ? "No matching Plex titles found" : "Keine passenden Plex-Titel gefunden",
            body: isEn
              ? "Your Plex Media Server responded, but no titles matched the current filter."
              : "Dein Plex Server hat geantwortet, aber kein Titel passt aktuell zu deinem Filter.",
            hint: isEn
              ? "Try clearing the library filter or disabling 'Unwatched only'."
              : "Tipp: Entferne ggf. den Mediathek-Filter oder deaktiviere „Nur ungesehene Titel“.",
          }),
          meta: { empty: true },
        };
      }

      const item = showcase.item;
      ctx.updateState({
        cursor: showcase.nextCursor,
        lastRatingKey: item.ratingKey,
        lastTitle: item.title,
      });

      const isLandscape = ctx.logicalWidth > ctx.logicalHeight;
      const isFullbleed = cfg.layoutStyle === "poster-fullbleed";
      const maxPosterW = isFullbleed
        ? Math.round(ctx.logicalWidth * 1.25)
        : isLandscape
          ? 700
          : 960;
      const maxPosterH = isFullbleed
        ? Math.round(ctx.logicalHeight * 1.25)
        : isLandscape
          ? 980
          : 1200;

      const posterUri = item.thumbPath
        ? await fetchImageAsDataUri(
            buildPlexPosterUrl(cleanUrl, item.thumbPath, maxPosterW, maxPosterH),
            {
              maxWidth: maxPosterW,
              maxHeight: maxPosterH,
              cacheRoot: ctx.pluginCacheDir,
              cacheKey: `plex-poster-${item.ratingKey}-${cfg.layoutStyle}-${ctx.logicalWidth}x${ctx.logicalHeight}`,
              headers: buildPlexHeaders(cleanToken),
            }
          )
        : null;

      return {
        kind: "html",
        html: buildActivePlexHtml({
          width: ctx.logicalWidth,
          height: ctx.logicalHeight,
          lang,
          item,
          sourceLabel: showcase.sourceLabel,
          posterUri,
          layoutStyle: cfg.layoutStyle,
          showRating: cfg.showRating,
          showTagline: cfg.showTagline,
          showViewerInfo: cfg.showViewerInfo,
        }),
        meta: {
          ratingKey: item.ratingKey,
          title: item.title,
          isNowPlaying: item.isNowPlaying,
          sourceLabel: showcase.sourceLabel,
          layoutStyle: cfg.layoutStyle,
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isAuthErr = msg.includes("401") || msg.includes("403");
      return {
        kind: "html",
        html: renderStatusCard({
          width: ctx.logicalWidth,
          height: ctx.logicalHeight,
          lang,
          isError: true,
          badge: isAuthErr
            ? isEn
              ? "AUTH FAILED"
              : "TOKEN UNGÜLTIG"
            : isEn
              ? "PLEX UNREACHABLE"
              : "PLEX NICHT ERREICHBAR",
          headline: isAuthErr
            ? isEn
              ? "Plex Token Rejected"
              : "Plex-Token abgelehnt"
            : isEn
              ? "Cannot Reach Plex Server"
              : "Plex Server nicht erreichbar",
          body: msg,
          hint: isEn
            ? "Check your Plex Server URL and X-Plex-Token in Screens & Studio."
            : "Prüfe die Plex Server-Adresse (z. B. http://192.168.1.100:32400) und den Plex-Token unter „Anzeigen & Studio“.",
        }),
        meta: { error: msg },
      };
    }
  },
};
