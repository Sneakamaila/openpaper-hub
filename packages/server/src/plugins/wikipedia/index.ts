import { z } from "zod";
import type { OpenPaperPlugin } from "../types.js";
import { escapeHtml, generateQrSvg, truncateProse } from "../utils/htmlHelpers.js";
import { cachedPluginData, fetchJsonWithTimeout } from "../utils/httpCache.js";
import { fetchImageAsDataUri } from "../utils/imageEmbed.js";

export const WikipediaConfigSchema = z.object({
  language: z.enum(["auto", "de", "en"]).default("auto"),
  showImage: z.boolean().default(true),
  showOnThisDay: z.boolean().default(true),
  showQrCode: z.boolean().default(true),
});

export type WikipediaConfig = z.infer<typeof WikipediaConfigSchema>;

interface WikimediaFeaturedResponse {
  tfa?: {
    titles?: { normalized?: string; display?: string };
    description?: string;
    extract?: string;
    thumbnail?: { source?: string };
    originalimage?: { source?: string };
    content_urls?: { desktop?: { page?: string } };
  };
  onthisday?: Array<{
    text?: string;
    year?: number;
  }>;
}

function getDatePartsInTz(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  let y = "2026";
  let m = "12";
  let d = "16";
  for (const p of parts) {
    if (p.type === "year") y = p.value;
    if (p.type === "month") m = p.value;
    if (p.type === "day") d = p.value;
  }
  return { y, m, d };
}

export const wikipediaPlugin: OpenPaperPlugin<WikipediaConfig> = {
  manifest: {
    id: "wikipedia",
    name: "Wikipedia · Artikel des Tages",
    description:
      "Täglicher Wikipedia-Artikel des Tages im hochwertigen Enzyklopädie-Layout inkl. Foto, 'Was geschah heute?' und QR-Code.",
    category: "info",
    icon: "BookOpen",
    recommendedPreset: "editorial-hybrid",
    supportsSync: false,
    groups: [
      { id: "source", label: "Sprache" },
      { id: "elements", label: "Inhalte auf der Seite" },
    ],
    fields: [
      {
        key: "language",
        label: "Wikipedia-Sprache",
        type: "select",
        group: "source",
        width: "full",
        defaultValue: "auto",
        options: [
          { value: "auto", label: "Systemsprache folgen (DE / EN)" },
          { value: "de", label: "Deutsch (de.wikipedia.org)" },
          { value: "en", label: "Englisch (en.wikipedia.org)" },
        ],
      },
      {
        key: "showImage",
        label: "Artikelbild einbinden",
        type: "boolean",
        group: "elements",
        width: "half",
        defaultValue: true,
      },
      {
        key: "showOnThisDay",
        label: "Historische Ereignisse ('Was geschah am ...?') anzeigen",
        type: "boolean",
        group: "elements",
        width: "half",
        defaultValue: true,
      },
      {
        key: "showQrCode",
        label: "QR-Code zum vollständigen Artikel anzeigen",
        type: "boolean",
        group: "elements",
        width: "full",
        defaultValue: true,
      },
    ],
  },
  configSchema: WikipediaConfigSchema,
  defaultConfig: WikipediaConfigSchema.parse({}),

  async render(ctx) {
    const now = new Date();
    const { y, m, d } = getDatePartsInTz(now, ctx.timezone);
    const lang = ctx.config.language === "auto" ? ctx.language : ctx.config.language;
    const isLandscape = ctx.logicalWidth > ctx.logicalHeight;
    const isSmall = Math.min(ctx.logicalWidth, ctx.logicalHeight) <= 500;
    const pad = isSmall ? 22 : 52;

    const { data: featured } = await cachedPluginData<WikimediaFeaturedResponse>(
      ctx.pluginCacheDir,
      `wiki-featured-${lang}-${y}-${m}-${d}`,
      6 * 60 * 60 * 1000,
      async () => {
        const url = `https://${lang}.wikipedia.org/api/rest_v1/feed/featured/${y}/${m}/${d}`;
        return fetchJsonWithTimeout<WikimediaFeaturedResponse>(url);
      }
    );

    const tfa = featured.tfa;
    const title =
      tfa?.titles?.normalized ||
      (lang === "de" ? "Wikipedia Artikel des Tages" : "Wikipedia Featured Article");
    const description = tfa?.description || "";
    const extract =
      tfa?.extract ||
      (lang === "de"
        ? "Heute liegt leider kein Featured-Artikeltext vor."
        : "No Featured Article summary is available for today.");
    const pageUrl =
      tfa?.content_urls?.desktop?.page ||
      `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;

    const imgUrl =
      ctx.config.showImage && !isSmall
        ? tfa?.thumbnail?.source || tfa?.originalimage?.source || null
        : null;

    const [photoUri, qrSvg] = await Promise.all([
      imgUrl
        ? fetchImageAsDataUri(imgUrl, {
            maxWidth: isLandscape ? 540 : 620,
            maxHeight: isLandscape ? 520 : 480,
            cacheRoot: ctx.pluginCacheDir,
            cacheKey: `wiki-${lang}-${y}${m}${d}-${title}`,
          })
        : Promise.resolve(null),
      ctx.config.showQrCode && !isSmall
        ? generateQrSvg(pageUrl).catch(() => "")
        : Promise.resolve(""),
    ]);

    const onThisDayItems = (featured.onthisday ?? [])
      .filter((e) => typeof e.year === "number" && Boolean(e.text))
      .slice(0, isLandscape ? 3 : 5);

    const dateReadable = new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-US", {
      timeZone: ctx.timezone,
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(now);

    const dayMonthOnly = new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-US", {
      timeZone: ctx.timezone,
      day: "numeric",
      month: "long",
    }).format(now);

    const trimmedExtract = truncateProse(extract, isSmall ? 240 : isLandscape ? 580 : 720);
    const firstChar = trimmedExtract.slice(0, 1);
    const restExtract = trimmedExtract.slice(1);

    const html = `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${ctx.logicalWidth}px;
    height: ${ctx.logicalHeight}px;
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
    gap: ${isSmall ? 10 : 22}px;
  }
  .header {
    border-bottom: ${isSmall ? 3 : 5}px solid #000000;
    padding-bottom: ${isSmall ? 8 : 16}px;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
  }
  .kicker {
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    font-size: ${isSmall ? 11 : 16}px;
    font-weight: 900;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #0000FF;
    margin-bottom: 6px;
  }
  h1 {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 28 : isLandscape ? 52 : 56}px;
    line-height: 1.04;
    font-weight: 900;
  }
  .subtitle {
    margin-top: 6px;
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    font-size: ${isSmall ? 13 : 21}px;
    font-weight: 600;
  }
  .date-pill {
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    border: 3px solid #000000;
    padding: ${isSmall ? "4px 8px" : "8px 16px"};
    font-size: ${isSmall ? 12 : 18}px;
    font-weight: 900;
    white-space: nowrap;
  }
  .article-grid {
    flex: 1;
    display: grid;
    grid-template-columns: ${
      isSmall
        ? "1fr"
        : isLandscape
          ? photoUri
            ? "1.2fr 0.8fr"
            : "1.3fr 0.7fr"
          : "1fr"
    };
    gap: ${isSmall ? 10 : 28}px;
    min-height: 0;
    align-content: start;
  }
  .portrait-hero {
    display: grid;
    grid-template-columns: ${photoUri && !isLandscape ? "1fr 440px" : "1fr"};
    gap: 28px;
    align-items: start;
  }
  .extract {
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    font-size: ${isSmall ? 15 : isLandscape ? 23 : 24}px;
    line-height: 1.48;
    text-align: left;
    hyphens: none;
  }
  .dropcap {
    float: left;
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 44 : 68}px;
    line-height: 0.85;
    font-weight: 900;
    padding-right: 6px;
    padding-top: 4px;
    color: #FF0000;
  }
  .photo-frame {
    border: 3px solid #000000;
    padding: 8px;
    background: #FFFFFF;
  }
  .photo-frame img {
    display: block;
    width: 100%;
    max-height: ${isLandscape ? 430 : 440}px;
    object-fit: cover;
  }
  .otd-box {
    border: 3px solid #000000;
    padding: 20px 24px;
    background: #FFFFFF;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .otd-title {
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    font-size: 16px;
    font-weight: 900;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    background: #000000;
    color: #FFFFFF;
    display: inline-block;
    padding: 4px 12px;
    align-self: flex-start;
  }
  .otd-row {
    display: flex;
    gap: 16px;
    align-items: baseline;
    font-size: 20px;
    line-height: 1.35;
    border-bottom: 1px solid #000000;
    padding-bottom: 10px;
  }
  .otd-row:last-child { border-bottom: none; padding-bottom: 0; }
  .otd-year {
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    font-weight: 900;
    font-size: 21px;
    color: #0000FF;
    min-width: 68px;
    flex-shrink: 0;
  }
  .footer {
    border-top: 3px solid #000000;
    padding-top: ${isSmall ? 8 : 14}px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
  }
  .footer-meta {
    font-size: ${isSmall ? 11 : 15}px;
    font-weight: 700;
    line-height: 1.35;
  }
  .qr-wrap {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .qr-wrap svg {
    width: 72px;
    height: 72px;
    display: block;
  }
  .qr-hint {
    font-size: 13px;
    font-weight: 800;
    text-align: right;
  }
</style>
</head>
<body>
  <div class="page">
    <header class="header">
      <div>
        <div class="kicker">Wikipedia · ${lang === "de" ? "Artikel des Tages" : "Featured Article"}</div>
        <h1>${escapeHtml(title)}</h1>
        ${description ? `<div class="subtitle">${escapeHtml(description)}</div>` : ""}
      </div>
      <div class="date-pill">${escapeHtml(dateReadable)}</div>
    </header>

    ${
      isLandscape && !isSmall
        ? `<div class="article-grid">
            <div style="display:flex;flex-direction:column;justify-content:space-between;gap:20px;">
              <p class="extract"><span class="dropcap">${escapeHtml(firstChar)}</span>${escapeHtml(
            restExtract
          )}</p>
              ${
                ctx.config.showOnThisDay && onThisDayItems.length > 0
                  ? `<section class="otd-box">
                      <div class="otd-title">${
                        lang === "de"
                          ? `Was geschah am ${escapeHtml(dayMonthOnly)}?`
                          : `On This Day · ${escapeHtml(dayMonthOnly)}`
                      }</div>
                      ${onThisDayItems
                        .map(
                          (item) => `<div class="otd-row">
                            <span class="otd-year">${item.year}</span>
                            <span>${escapeHtml(truncateProse(item.text ?? "", 180))}</span>
                          </div>`
                        )
                        .join("")}
                    </section>`
                  : ""
              }
            </div>
            ${
              photoUri
                ? `<div class="photo-frame"><img src="${photoUri}" alt="${escapeHtml(title)}"/></div>`
                : ""
            }
          </div>`
        : `<div class="article-grid">
            <div class="portrait-hero">
              <p class="extract"><span class="dropcap">${escapeHtml(firstChar)}</span>${escapeHtml(
            restExtract
          )}</p>
              ${
                photoUri
                  ? `<div class="photo-frame"><img src="${photoUri}" alt="${escapeHtml(title)}"/></div>`
                  : ""
              }
            </div>
            ${
              ctx.config.showOnThisDay && !isSmall && onThisDayItems.length > 0
                ? `<section class="otd-box">
                    <div class="otd-title">${
                      lang === "de"
                        ? `Was geschah am ${escapeHtml(dayMonthOnly)}?`
                        : `On This Day · ${escapeHtml(dayMonthOnly)}`
                    }</div>
                    ${onThisDayItems
                      .map(
                        (item) => `<div class="otd-row">
                          <span class="otd-year">${item.year}</span>
                          <span>${escapeHtml(truncateProse(item.text ?? "", 235))}</span>
                        </div>`
                      )
                      .join("")}
                  </section>`
                : ""
            }
          </div>`
    }

    <footer class="footer">
      <div class="footer-meta">
        <div>${lang === "de" ? "Die freie Enzyklopädie" : "The Free Encyclopedia"} · Wikipedia (${lang}.wikipedia.org) · CC BY-SA 4.0</div>
        <div>OpenPaper Hub · Spectra-6 Edition</div>
      </div>
      ${
        qrSvg
          ? `<div class="qr-wrap">
              <div class="qr-hint">${lang === "de" ? "Artikel<br/>lesen →" : "Read<br/>article →"}</div>
              ${qrSvg}
            </div>`
          : ""
      }
    </footer>
  </div>
</body>
</html>`;

    return {
      kind: "html",
      html,
      meta: {
        title,
        language: lang,
        date: `${y}-${m}-${d}`,
      },
    };
  },
};
