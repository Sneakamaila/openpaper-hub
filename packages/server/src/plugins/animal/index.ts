import { z } from "zod";
import type { OpenPaperPlugin } from "../types.js";
import {
  escapeHtml,
  generateQrSvg,
  getDayOfYear,
  truncateProse,
} from "../utils/htmlHelpers.js";
import { cachedPluginData, fetchJsonWithTimeout } from "../utils/httpCache.js";
import { fetchImageAsDataUri } from "../utils/imageEmbed.js";
import { ANIMAL_CATALOG, getIucnMeta, type AnimalEntry } from "./catalog.js";
import { ANIMAL_CATALOG_EN } from "./catalogEn.js";

export const AnimalConfigSchema = z.object({
  selectionMode: z.enum(["daily", "random"]).default("daily"),
  showFunFact: z.boolean().default(true),
  showConservationStatus: z.boolean().default(true),
  showQrCode: z.boolean().default(false),
});

export type AnimalConfig = z.infer<typeof AnimalConfigSchema>;

interface WikiSummaryResponse {
  title?: string;
  extract?: string;
  thumbnail?: { source?: string };
  originalimage?: { source?: string };
  content_urls?: { desktop?: { page?: string } };
}

function selectAnimal(
  mode: AnimalConfig["selectionMode"],
  now: Date,
  timeZone: string
): { entry: AnimalEntry; plateNumber: number } {
  if (mode === "random") {
    const idx = Math.floor(Math.random() * ANIMAL_CATALOG.length);
    return { entry: ANIMAL_CATALOG[idx]!, plateNumber: idx + 1 };
  }
  const day = getDayOfYear(now, timeZone);
  const idx = (day - 1) % ANIMAL_CATALOG.length;
  return { entry: ANIMAL_CATALOG[idx]!, plateNumber: idx + 1 };
}

export const animalPlugin: OpenPaperPlugin<AnimalConfig> = {
  manifest: {
    id: "animal",
    name: "Tier des Tages (Enzyklopädie)",
    description:
      "Naturkunde-Tafel im ‚Brehms Tierleben‘-Stil mit 60 kuratierten Tierarten, Wikipedia-Foto, Steckbrief, Schutzstatus & Fun Fact.",
    category: "info",
    icon: "PawPrint",
    recommendedPreset: "editorial-hybrid",
    supportsSync: false,
    groups: [
      { id: "selection", label: "Wechsel-Rhythmus" },
      { id: "elements", label: "Tafel-Elemente" },
    ],
    fields: [
      {
        key: "selectionMode",
        label: "Auswahlmodus",
        type: "select",
        group: "selection",
        width: "full",
        defaultValue: "daily",
        options: [
          { value: "daily", label: "Täglich wechselnd (Tier des Tages)" },
          { value: "random", label: "Zufällig bei jedem Wechsel" },
        ],
      },
      {
        key: "showFunFact",
        label: "‚Wusstest du schon?‘-Kasten anzeigen",
        type: "boolean",
        group: "elements",
        width: "half",
        defaultValue: true,
      },
      {
        key: "showConservationStatus",
        label: "Artenschutz-Status anzeigen (z. B. Gefährdet)",
        type: "boolean",
        group: "elements",
        width: "half",
        defaultValue: true,
      },
      {
        key: "showQrCode",
        label: "QR-Code zum Wikipedia-Eintrag anzeigen",
        type: "boolean",
        group: "elements",
        width: "full",
        defaultValue: false,
      },
    ],
  },
  configSchema: AnimalConfigSchema,
  defaultConfig: AnimalConfigSchema.parse({}),

  async render(ctx) {
    const lang = ctx.language;
    const isEn = lang === "en";
    const now = new Date();
    const { entry, plateNumber } = selectAnimal(
      ctx.config.selectionMode,
      now,
      ctx.timezone
    );
    const enInfo = ANIMAL_CATALOG_EN[entry.slug];
    const displayName = isEn && enInfo ? enInfo.name : entry.germanName;
    const displayGroup = isEn && enInfo ? enInfo.group : entry.group;
    const displayHabitat = isEn && enInfo ? enInfo.habitat : entry.habitat;
    const displayFunFact = isEn && enInfo ? enInfo.funFact : entry.funFact;
    const displayFallbackSummary = isEn && enInfo ? enInfo.fallbackSummary : entry.fallbackSummary;
    const displaySizeWeight = isEn ? entry.sizeWeight.replace(/(\d),(\d)/g, "$1.$2") : entry.sizeWeight;

    const isLandscape = ctx.logicalWidth > ctx.logicalHeight;
    const isSmall = Math.min(ctx.logicalWidth, ctx.logicalHeight) <= 500;
    const pad = isSmall ? 18 : 44;

    const wikiLookupTitle = isEn ? entry.latinName.replace(/ /g, "_") : entry.slug;
    const wikiHost = isEn ? "en.wikipedia.org" : "de.wikipedia.org";

    let summaryData: WikiSummaryResponse | null = null;
    try {
      const { data } = await cachedPluginData<WikiSummaryResponse>(
        ctx.pluginCacheDir,
        `animal-wiki-${lang}-${entry.slug}`,
        7 * 24 * 60 * 60 * 1000,
        () =>
          fetchJsonWithTimeout<WikiSummaryResponse>(
            `https://${wikiHost}/api/rest_v1/page/summary/${encodeURIComponent(wikiLookupTitle)}`
          )
      );
      summaryData = data;
    } catch {
      summaryData = null;
    }

    let imgUrl =
      !isSmall
        ? summaryData?.originalimage?.source || summaryData?.thumbnail?.source || null
        : null;

    if (isEn && !isSmall && !imgUrl) {
      try {
        const { data: deSummary } = await cachedPluginData<WikiSummaryResponse>(
          ctx.pluginCacheDir,
          `animal-wiki-de-${entry.slug}`,
          7 * 24 * 60 * 60 * 1000,
          () =>
            fetchJsonWithTimeout<WikiSummaryResponse>(
              `https://de.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(entry.slug)}`
            )
        );
        imgUrl = deSummary?.originalimage?.source || deSummary?.thumbnail?.source || null;
      } catch {
        // ignore fallback image failure
      }
    }

    const wikiUrl =
      summaryData?.content_urls?.desktop?.page ||
      `https://${wikiHost}/wiki/${encodeURIComponent(wikiLookupTitle)}`;

    const [photoUri, qrSvg] = await Promise.all([
      imgUrl
        ? fetchImageAsDataUri(imgUrl, {
            maxWidth: isLandscape ? 580 : 1040,
            maxHeight: isLandscape ? 620 : 540,
            cacheRoot: ctx.pluginCacheDir,
            cacheKey: `animal-img-${entry.slug}`,
          })
        : Promise.resolve(null),
      ctx.config.showQrCode && !isSmall
        ? generateQrSvg(wikiUrl).catch(() => "")
        : Promise.resolve(""),
    ]);

    const bodyText = truncateProse(
      summaryData?.extract || displayFallbackSummary,
      isSmall ? 205 : isLandscape ? 490 : 650
    );
    const iucn = getIucnMeta(entry.iucnStatus, lang);
    const plateStr = String(plateNumber).padStart(3, "0");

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
  .outer {
    width: 100%;
    height: 100%;
    padding: ${pad}px;
  }
  .plate-border {
    width: 100%;
    height: 100%;
    border: ${isSmall ? 3 : 5}px double #000000;
    padding: ${isSmall ? 12 : 30}px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: ${isSmall ? 8 : 18}px;
  }
  .top-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2px solid #000000;
    padding-bottom: ${isSmall ? 6 : 10}px;
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    font-size: ${isSmall ? 11 : 16}px;
    font-weight: 900;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }
  .iucn-badge {
    padding: ${isSmall ? "2px 6px" : "4px 12px"};
    border: 2px solid #000000;
    font-size: ${isSmall ? 10 : 13}px;
    font-weight: 900;
    letter-spacing: 0.06em;
  }
  .content {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: ${isLandscape && photoUri && !isSmall ? "0.92fr 1.08fr" : "1fr"};
    grid-template-rows: ${!isLandscape && photoUri && !isSmall ? "auto 1fr" : "1fr"};
    gap: ${isSmall ? 10 : 28}px;
    align-items: stretch;
  }
  .photo-wrap {
    border: 3px solid #000000;
    padding: 8px;
    background: #FFFFFF;
    align-self: start;
    overflow: hidden;
  }
  .photo-wrap img {
    display: block;
    width: 100%;
    height: ${isLandscape ? "560px" : "550px"};
    object-fit: cover;
  }
  .info-col {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    gap: ${isSmall ? 8 : 14}px;
  }
  .title-block h1 {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 30 : isLandscape ? 54 : 58}px;
    line-height: 1.02;
    font-weight: 900;
  }
  .latin {
    margin-top: 4px;
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 15 : 26}px;
    font-style: italic;
    font-weight: 700;
    color: #0000FF;
  }
  .facts-strip {
    display: grid;
    grid-template-columns: repeat(${isSmall ? 1 : 3}, 1fr);
    gap: ${isSmall ? 6 : 12}px;
    border-top: 3px solid #000000;
    border-bottom: 3px solid #000000;
    padding: ${isSmall ? "6px 0" : "12px 0"};
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
  }
  .fact-k {
    font-size: ${isSmall ? 10 : 14}px;
    font-weight: 900;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .fact-v {
    margin-top: 3px;
    font-size: ${isSmall ? 13 : 19}px;
    font-weight: 700;
    line-height: 1.25;
  }
  .portrait-copy {
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    font-size: ${isSmall ? 15 : 24}px;
    line-height: 1.46;
    text-align: left;
    hyphens: none;
  }
  .fun-box {
    margin-top: auto;
    border: 3px solid #000000;
    background: #FFFF00;
    color: #000000;
    padding: ${isSmall ? "8px 10px" : "14px 18px"};
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
  }
  .fun-k {
    font-size: ${isSmall ? 10 : 13}px;
    font-weight: 900;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    margin-bottom: 4px;
  }
  .fun-v {
    font-size: ${isSmall ? 13 : 19}px;
    font-weight: 700;
    line-height: 1.34;
  }
  .footer {
    border-top: 2px solid #000000;
    padding-top: 8px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-family: "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif;
    font-size: ${isSmall ? 10 : 14}px;
    font-weight: 700;
  }
  .qr svg {
    width: 58px;
    height: 58px;
    display: block;
  }
</style>
</head>
<body>
  <div class="outer">
    <div class="plate-border">
      <header class="top-bar">
        <span>${isEn ? `Plate No. ${plateStr} · Natural History Archive` : `Tafel Nr. ${plateStr} · Naturkunde-Archiv`}</span>
        ${
          ctx.config.showConservationStatus
            ? `<span class="iucn-badge" style="background:${iucn.bg};color:${iucn.fg};">${escapeHtml(
                iucn.label
              )}</span>`
            : `<span>${isEn ? "Animal of the Day" : "Tier des Tages"}</span>`
        }
      </header>

      <div class="content">
        ${
          photoUri
            ? `<div class="photo-wrap"><img src="${photoUri}" alt="${escapeHtml(displayName)}"/></div>`
            : ""
        }

        <div class="info-col">
          <div class="title-block">
            <h1>${escapeHtml(displayName)}</h1>
            <div class="latin">${escapeHtml(entry.latinName)}</div>
          </div>

          <div class="facts-strip">
            <div>
              <div class="fact-k">${isEn ? "Class / Group" : "Klasse / Gruppe"}</div>
              <div class="fact-v">${escapeHtml(displayGroup)}</div>
            </div>
            <div>
              <div class="fact-k">${isEn ? "Habitat" : "Lebensraum"}</div>
              <div class="fact-v">${escapeHtml(displayHabitat)}</div>
            </div>
            <div>
              <div class="fact-k">${isEn ? "Size & Weight" : "Größe & Gewicht"}</div>
              <div class="fact-v">${escapeHtml(displaySizeWeight)}</div>
            </div>
          </div>

          <p class="portrait-copy">${escapeHtml(bodyText)}</p>

          ${
            ctx.config.showFunFact
              ? `<div class="fun-box">
                  <div class="fun-k">${isEn ? "Did you know?" : "Wusstest du schon?"}</div>
                  <div class="fun-v">${escapeHtml(displayFunFact)}</div>
                </div>`
              : ""
          }
        </div>
      </div>

      <footer class="footer">
        <span>${isEn ? `OpenPaper Hub · Wildlife Plate No. ${plateStr}` : `OpenPaper Hub · Tierporträt Nr. ${plateStr}`}</span>
        ${qrSvg ? `<div class="qr">${qrSvg}</div>` : `<span>${isEn ? "Source: Wikipedia (CC BY-SA 4.0)" : "Quelle: Wikipedia (CC BY-SA 4.0)"}</span>`}
      </footer>
    </div>
  </div>
</body>
</html>`;

    return {
      kind: "html",
      html,
      meta: {
        germanName: entry.germanName,
        latinName: entry.latinName,
        plateNumber,
        iucnStatus: entry.iucnStatus,
      },
    };
  },
};
