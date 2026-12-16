import { z } from "zod";
import type { OpenPaperPlugin } from "../types.js";
import { escapeHtml, getIsoWeekNumber, truncateText } from "../utils/htmlHelpers.js";
import { cachedPluginData, fetchTextWithTimeout } from "../utils/httpCache.js";
import { fetchImageAsDataUri } from "../utils/imageEmbed.js";
import { parseRssOrAtomFeed, type RssItem } from "../utils/rssParser.js";
import {
  describeWmoCode,
  fetchWeatherBundle,
  renderSpectraWeatherIcon,
} from "../weather/openMeteo.js";

const DEFAULT_FEEDS = "https://www.tagesschau.de/infoservices/alle-meldungen-100~rss2.xml";

export const NewspaperConfigSchema = z.object({
  mastheadTitle: z.string().min(1).max(60).default("DER MORGENKURIER"),
  mastheadSubtitle: z
    .string()
    .max(100)
    .default("Unabhängige Tagesübersicht für Politik, Wirtschaft & Weltgeschehen"),
  feedUrls: z.string().max(2000).default(DEFAULT_FEEDS),
  maxArticles: z.number().int().min(3).max(10).default(6),
  showLeadPhoto: z.boolean().default(true),
  showWeatherBox: z.boolean().default(true),
  weatherLocation: z.string().max(80).default("Berlin"),
});

export type NewspaperConfig = z.infer<typeof NewspaperConfigSchema>;

async function loadMergedFeeds(feedUrlsRaw: string, cacheRoot: string): Promise<RssItem[]> {
  const urls = feedUrlsRaw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter((s) => s.startsWith("http://") || s.startsWith("https://"));

  const effectiveUrls = urls.length > 0 ? urls : [DEFAULT_FEEDS];

  const feedResults = await Promise.all(
    effectiveUrls.map(async (url) => {
      try {
        const { data } = await cachedPluginData<RssItem[]>(
          cacheRoot,
          `rss-${url}`,
          15 * 60 * 1000,
          async () => {
            const xml = await fetchTextWithTimeout(url, 12_000, "application/rss+xml, application/xml, text/xml");
            return parseRssOrAtomFeed(xml, new URL(url).hostname.replace(/^www\./, ""));
          }
        );
        return data;
      } catch {
        return [];
      }
    })
  );

  const merged: RssItem[] = [];
  const seenTitles = new Set<string>();
  for (const list of feedResults) {
    for (const item of list) {
      const norm = item.title.toLowerCase().replace(/[^a-z0-9äöüß]+/g, "");
      if (!norm || seenTitles.has(norm)) continue;
      seenTitles.add(norm);
      merged.push(item);
    }
  }

  merged.sort((a, b) => b.timestampMs - a.timestampMs);
  return merged;
}

function formatPubTime(item: RssItem, timeZone: string): string {
  if (!item.timestampMs) return "";
  return new Intl.DateTimeFormat("de-DE", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(item.timestampMs));
}

export const newspaperPlugin: OpenPaperPlugin<NewspaperConfig> = {
  manifest: {
    id: "newspaper",
    name: "Zeitung (Erste Seite / RSS)",
    description:
      "Klassische Zeitungs-Titelseite aus beliebigen RSS/Atom-Feeds (z. B. Tagesschau, Heise, ZEIT) mit Leitartikel, Foto & Wetter-Ecke.",
    category: "info",
    icon: "Newspaper",
    recommendedPreset: "editorial-hybrid",
    supportsSync: false,
    fields: [
      {
        key: "mastheadTitle",
        label: "Zeitungstitel",
        type: "text",
        defaultValue: "DER MORGENKURIER",
      },
      {
        key: "mastheadSubtitle",
        label: "Unterzeile",
        type: "text",
        defaultValue:
          "Unabhängige Tagesübersicht für Politik, Wirtschaft & Weltgeschehen",
      },
      {
        key: "feedUrls",
        label: "RSS / Atom Feed-URLs (eine pro Zeile)",
        type: "textarea",
        defaultValue: DEFAULT_FEEDS,
        description:
          "Unterstützt mehrere Feeds gleichzeitig (werden chronologisch zusammengeführt).",
      },
      {
        key: "maxArticles",
        label: "Anzahl Artikel auf Titelseite",
        type: "number",
        min: 3,
        max: 10,
        defaultValue: 6,
      },
      {
        key: "showLeadPhoto",
        label: "Titelbild des Leitartikels anzeigen",
        type: "boolean",
        defaultValue: true,
      },
      {
        key: "showWeatherBox",
        label: "Wetter-Kasten oben rechts einblenden",
        type: "boolean",
        defaultValue: true,
      },
      {
        key: "weatherLocation",
        label: "Wetter-Ort",
        type: "text",
        defaultValue: "Berlin",
      },
    ],
  },
  configSchema: NewspaperConfigSchema,
  defaultConfig: NewspaperConfigSchema.parse({}),

  async render(ctx) {
    const now = new Date();
    const isLandscape = ctx.logicalWidth > ctx.logicalHeight;
    const isSmall = Math.min(ctx.logicalWidth, ctx.logicalHeight) <= 500;
    const pad = isSmall ? 22 : 48;

    const [items, weather] = await Promise.all([
      loadMergedFeeds(ctx.config.feedUrls, ctx.pluginCacheDir),
      ctx.config.showWeatherBox && !isSmall
        ? fetchWeatherBundle({
            location: ctx.config.weatherLocation,
            forecastDays: 3,
            timezone: ctx.timezone,
            cacheRoot: ctx.pluginCacheDir,
          }).catch(() => null)
        : Promise.resolve(null),
    ]);

    const selected = items.slice(0, isSmall ? 3 : ctx.config.maxArticles);
    const lead = selected[0];
    const secondary = selected.slice(1, isLandscape ? 4 : 3);
    const ticker = selected.slice(isLandscape ? 4 : 3);

    const leadPhotoUrl =
      ctx.config.showLeadPhoto && !isSmall
        ? lead?.imageUrl || selected.find((a) => Boolean(a.imageUrl))?.imageUrl || null
        : null;

    const leadPhotoDataUri = leadPhotoUrl
      ? await fetchImageAsDataUri(leadPhotoUrl, {
          maxWidth: isLandscape ? 560 : 620,
          maxHeight: isLandscape ? 380 : 420,
          cacheRoot: ctx.pluginCacheDir,
          cacheKey: `news-${leadPhotoUrl}`,
        })
      : null;

    const dateFull = new Intl.DateTimeFormat("de-DE", {
      timeZone: ctx.timezone,
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(now);
    const kw = getIsoWeekNumber(now, ctx.timezone);

    const weatherEarHtml = weather
      ? `<div class="ear-right">
          <div class="ear-wx-icon">${renderSpectraWeatherIcon(weather.current.code, 44, weather.current.isDay)}</div>
          <div>
            <div class="ear-wx-temp">${Math.round(weather.current.temp)}°C · ${escapeHtml(
          weather.locationName
        )}</div>
            <div class="ear-wx-sub">${escapeHtml(describeWmoCode(weather.current.code).label)}</div>
          </div>
        </div>`
      : `<div class="ear-right"><div class="ear-wx-temp">KW ${kw}</div><div class="ear-wx-sub">Tagesausgabe</div></div>`;

    const html = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${ctx.logicalWidth}px;
    height: ${ctx.logicalHeight}px;
    background: #FFFFFF;
    color: #000000;
    font-family: "Liberation Serif", "DejaVu Serif", Georgia, serif;
    overflow: hidden;
  }
  .page {
    width: 100%;
    height: 100%;
    padding: ${pad}px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: ${isSmall ? 10 : 18}px;
  }
  .masthead {
    border-bottom: 5px double #000000;
    padding-bottom: ${isSmall ? 8 : 14}px;
  }
  .masthead-top {
    display: grid;
    grid-template-columns: ${isSmall ? "1fr" : "240px 1fr 240px"};
    align-items: center;
    gap: 16px;
  }
  .ear-left {
    border: 2px solid #000000;
    padding: 8px 12px;
    font-family: "Liberation Sans", "DejaVu Sans", Arial, sans-serif;
    font-size: 14px;
    line-height: 1.35;
  }
  .ear-left strong { display: block; font-size: 15px; text-transform: uppercase; letter-spacing: 0.06em; }
  .ear-right {
    border: 2px solid #000000;
    padding: 6px 12px;
    display: flex;
    align-items: center;
    gap: 10px;
    font-family: "Liberation Sans", "DejaVu Sans", Arial, sans-serif;
  }
  .ear-wx-temp { font-size: 17px; font-weight: 900; }
  .ear-wx-sub { font-size: 13px; font-weight: 600; }
  .title-wrap { text-align: center; }
  .title {
    font-size: ${isSmall ? 30 : isLandscape ? 54 : 52}px;
    font-weight: 900;
    letter-spacing: 0.03em;
    line-height: 1;
    text-transform: uppercase;
  }
  .subtitle {
    margin-top: 6px;
    font-family: "Liberation Sans", "DejaVu Sans", Arial, sans-serif;
    font-size: ${isSmall ? 11 : 14}px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .dateline {
    margin-top: ${isSmall ? 6 : 10}px;
    padding-top: 6px;
    border-top: 2px solid #000000;
    display: flex;
    justify-content: space-between;
    font-family: "Liberation Sans", "DejaVu Sans", Arial, sans-serif;
    font-size: ${isSmall ? 11 : 14}px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .lead {
    border-bottom: 3px solid #000000;
    padding-bottom: ${isSmall ? 10 : 20}px;
    display: grid;
    grid-template-columns: ${leadPhotoDataUri ? (isLandscape ? "1.15fr 0.85fr" : "1.1fr 0.9fr") : "1fr"};
    gap: ${isSmall ? 12 : 24}px;
    align-items: start;
  }
  .kicker {
    display: inline-block;
    background: #FF0000;
    color: #FFFFFF;
    font-family: "Liberation Sans", "DejaVu Sans", Arial, sans-serif;
    font-size: ${isSmall ? 11 : 14}px;
    font-weight: 900;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    padding: 3px 10px;
    margin-bottom: 8px;
  }
  .lead h1 {
    font-size: ${isSmall ? 24 : isLandscape ? 42 : 44}px;
    line-height: 1.08;
    font-weight: 900;
    margin-bottom: 10px;
  }
  .lead p {
    font-size: ${isSmall ? 14 : 21}px;
    line-height: 1.42;
  }
  .lead-meta {
    margin-top: 8px;
    font-family: "Liberation Sans", "DejaVu Sans", Arial, sans-serif;
    font-size: 13px;
    font-weight: 700;
  }
  .lead-photo-frame {
    border: 2px solid #000000;
    padding: 5px;
    background: #FFFFFF;
  }
  .lead-photo-frame img {
    display: block;
    width: 100%;
    height: ${isLandscape ? 290 : 320}px;
    object-fit: cover;
  }
  .lower {
    flex: 1;
    display: grid;
    grid-template-columns: ${
      isSmall
        ? "1fr"
        : ticker.length > 0
          ? isLandscape
            ? "repeat(3, 1fr) 0.95fr"
            : "1fr 1fr"
          : isLandscape
            ? "repeat(3, 1fr)"
            : "1fr 1fr"
    };
    gap: ${isSmall ? 10 : 22}px;
    overflow: hidden;
  }
  .col-article {
    border-right: 2px solid #000000;
    padding-right: 18px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .col-article:last-child { border-right: none; padding-right: 0; }
  .art-tag {
    font-family: "Liberation Sans", "DejaVu Sans", Arial, sans-serif;
    font-size: 12px;
    font-weight: 900;
    color: #0000FF;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .col-article h2 {
    font-size: ${isSmall ? 17 : 25}px;
    line-height: 1.15;
    font-weight: 900;
  }
  .col-article p {
    font-size: ${isSmall ? 13 : 18}px;
    line-height: 1.38;
  }
  .ticker-box {
    border-top: ${isLandscape ? "none" : "3px solid #000000"};
    padding-top: ${isLandscape ? "0" : "14px"};
    grid-column: ${!isLandscape && ticker.length > 0 ? "1 / -1" : "auto"};
  }
  .ticker-head {
    font-family: "Liberation Sans", "DejaVu Sans", Arial, sans-serif;
    font-size: 14px;
    font-weight: 900;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    margin-bottom: 10px;
    background: #000000;
    color: #FFFFFF;
    display: inline-block;
    padding: 3px 10px;
  }
  .ticker-list {
    display: grid;
    grid-template-columns: ${!isLandscape && ticker.length > 1 ? "1fr 1fr" : "1fr"};
    gap: 10px 22px;
  }
  .ticker-item {
    border-bottom: 1px solid #000000;
    padding-bottom: 8px;
  }
  .ticker-item:last-child { border-bottom: none; }
  .ticker-item strong {
    display: block;
    font-size: 18px;
    line-height: 1.2;
  }
  .ticker-item span {
    font-family: "Liberation Sans", "DejaVu Sans", Arial, sans-serif;
    font-size: 12px;
    font-weight: 700;
  }
  .footer {
    border-top: 3px solid #000000;
    padding-top: 8px;
    display: flex;
    justify-content: space-between;
    font-family: "Liberation Sans", "DejaVu Sans", Arial, sans-serif;
    font-size: ${isSmall ? 10 : 14}px;
    font-weight: 700;
  }
</style>
</head>
<body>
  <div class="page">
    <header class="masthead">
      <div class="masthead-top">
        ${
          !isSmall
            ? `<div class="ear-left">
                <strong>Ausgabe · KW ${kw}</strong>
                <div>${escapeHtml(dateFull)}</div>
              </div>`
            : ""
        }
        <div class="title-wrap">
          <div class="title">${escapeHtml(ctx.config.mastheadTitle)}</div>
          ${
            ctx.config.mastheadSubtitle && !isSmall
              ? `<div class="subtitle">${escapeHtml(ctx.config.mastheadSubtitle)}</div>`
              : ""
          }
        </div>
        ${!isSmall ? weatherEarHtml : ""}
      </div>
      <div class="dateline">
        <span>${escapeHtml(dateFull)}</span>
        <span>${selected.length} Meldungen</span>
      </div>
    </header>

    ${
      lead
        ? `<section class="lead">
            <div>
              <div class="kicker">Titelthema · ${escapeHtml(lead.source)}</div>
              <h1>${escapeHtml(truncateText(lead.title, 110))}</h1>
              <p>${escapeHtml(truncateText(lead.description || lead.title, isLandscape ? 300 : 340))}</p>
              <div class="lead-meta">${
                formatPubTime(lead, ctx.timezone)
                  ? `Veröffentlicht um ${formatPubTime(lead, ctx.timezone)} Uhr`
                  : "Aktuelle Eilmeldung"
              }</div>
            </div>
            ${
              leadPhotoDataUri
                ? `<div class="lead-photo-frame"><img src="${leadPhotoDataUri}" alt="Titelbild"/></div>`
                : ""
            }
          </section>`
        : `<section class="lead"><div><h1>Keine Feed-Einträge geladen</h1><p>Bitte überprüfe deine RSS-Feed-URLs in den Modul-Einstellungen.</p></div></section>`
    }

    <section class="lower">
      ${secondary
        .map(
          (item) => `<article class="col-article">
            <div class="art-tag">${escapeHtml(item.source)}${
              formatPubTime(item, ctx.timezone)
                ? ` · ${formatPubTime(item, ctx.timezone)}`
                : ""
            }</div>
            <h2>${escapeHtml(truncateText(item.title, 95))}</h2>
            <p>${escapeHtml(truncateText(item.description, isLandscape ? 185 : 220))}</p>
          </article>`
        )
        .join("")}

      ${
        ticker.length > 0 && !isSmall
          ? `<aside class="ticker-box">
              <div class="ticker-head">Kurz gemeldet</div>
              <div class="ticker-list">
                ${ticker
                  .map(
                    (t) => `<div class="ticker-item">
                      <strong>${escapeHtml(truncateText(t.title, 85))}</strong>
                      <span>${escapeHtml(t.source)}${
                      formatPubTime(t, ctx.timezone)
                        ? ` · ${formatPubTime(t, ctx.timezone)} Uhr`
                        : ""
                    }</span>
                    </div>`
                  )
                  .join("")}
              </div>
            </aside>`
          : ""
      }
    </section>

    <footer class="footer">
      <span>OpenPaper Hub · Druckfrisch gerendert</span>
      <span>${escapeHtml(ctx.timezone)}</span>
    </footer>
  </div>
</body>
</html>`;

    return {
      kind: "html",
      html,
      meta: {
        articleCount: selected.length,
        leadTitle: lead?.title ?? null,
      },
    };
  },
};
