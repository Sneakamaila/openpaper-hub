import sharp from "sharp";
import { z } from "zod";
import type { AppLanguage } from "@openpaper/shared";
import type { OpenPaperPlugin } from "../types.js";
import { escapeHtml, generateQrSvg, truncateText } from "../utils/htmlHelpers.js";
import { fetchImageAsDataUri } from "../utils/imageEmbed.js";
import {
  fetchArtworkForConfig,
  type ArtworkRecord,
  type ArtStylePreset,
} from "./artClient.js";
import { renderGenerativeArtwork } from "./generativeStudio.js";
import { hasDarkMuseumStudioBackdrop } from "./imageQuality.js";

export const ArtGalleryConfigSchema = z.object({
  source: z
    .enum([
      "modern-mix",
      "all",
      "generative",
      "openverse",
      "unsplash",
      "cma",
      "met",
      "rijksmuseum",
      "vam",
    ])
    .default("modern-mix"),
  stylePreset: z
    .enum([
      "modern-curated",
      "bauhaus-geometric",
      "modern-abstract",
      "midcentury-minimal",
      "contemporary-photo",
      "street-pop",
      "posters-artdeco",
      "ukiyo-e",
      "still-life-botanical",
      "maritime-nature",
      "impressionism",
      "romanticism",
      "baroque-dutch",
      "renaissance",
      "portraits",
      "classical-ancient",
      "art-nouveau",
      "all",
    ])
    .default("modern-curated"),
  generativeStyle: z
    .enum(["all", "bauhaus", "mondrian", "midcentury", "swiss-poster", "color-field", "op-art"])
    .default("all"),
  artworkType: z
    .enum(["paintings", "prints-drawings", "posters-graphic", "photography", "all"])
    .default("all"),
  epoch: z
    .enum(["all", "before-1500", "1500-1700", "1700-1850", "1850-1910", "after-1910"])
    .default("all"),
  artistQuery: z.string().default(""),
  searchQuery: z.string().default(""),
  highlightsOnly: z.boolean().default(true),
  orientationFilter: z.enum(["prefer-matching", "only-matching", "all"]).default("prefer-matching"),
  studioBorderFilter: z.boolean().default(true),
  selectionMode: z.enum(["daily", "rotate"]).default("daily"),
  layoutStyle: z
    .enum(["museum-plaque", "gallery-full", "catalog-card", "artwork-fullbleed"])
    .default("artwork-fullbleed"),
  frameFit: z.enum(["contain", "cover"]).default("contain"),
  showDescription: z.boolean().default(true),
  showQrCode: z.boolean().default(true),
  unsplashAccessKey: z.string().default(""),
});

export type ArtGalleryConfig = z.infer<typeof ArtGalleryConfigSchema>;

const STYLE_LABELS: Record<ArtStylePreset, { de: string; en: string }> = {
  "modern-curated": { de: "Kuratiert Modern (Mix)", en: "Curated Modern (Mix)" },
  "bauhaus-geometric": { de: "Bauhaus & Konstruktivismus", en: "Bauhaus & Constructivism" },
  "modern-abstract": { de: "Moderne & Abstrakt", en: "Modern & Abstract" },
  "midcentury-minimal": { de: "Mid-Century & Minimalismus", en: "Mid-Century & Minimalism" },
  "contemporary-photo": {
    de: "Moderne Architektur & Fotokunst",
    en: "Modern Architecture & Photo Art",
  },
  "street-pop": { de: "Street Art & Pop Grafik", en: "Street Art & Pop Graphic" },
  "posters-artdeco": { de: "Art Deco & Ausstellungsplakate", en: "Art Deco & Vintage Posters" },
  "ukiyo-e": { de: "Japanische Holzschnitte", en: "Japanese Woodblock Prints" },
  "still-life-botanical": { de: "Botanik & Moderne Flora", en: "Botanical & Floral Prints" },
  "maritime-nature": { de: "Meer, Landschaft & Natur", en: "Maritime, Landscape & Nature" },
  impressionism: { de: "Impressionismus", en: "Impressionism" },
  romanticism: { de: "Romantik & Landschaft", en: "Romanticism & Landscape" },
  "baroque-dutch": { de: "Niederländische Meister & Barock", en: "Dutch Golden Age & Baroque" },
  renaissance: { de: "Renaissance", en: "Renaissance" },
  portraits: { de: "Porträts", en: "Portraits" },
  "classical-ancient": { de: "Antike & Klassik", en: "Antiquity & Classical" },
  "art-nouveau": { de: "Jugendstil & Plakatkunst", en: "Art Nouveau & Posters" },
  all: { de: "Alle Stile", en: "All Styles" },
};

function formatRelaxationBadge(note: string | undefined, isEn: boolean): string | null {
  switch (note) {
    case "highlights-relaxed":
      return isEn ? "Expanded beyond Highlights" : "Erweitert (auch Nicht-Highlights)";
    case "filters-relaxed":
      return isEn ? "Broadened Epoch/Medium Filter" : "Epoche/Werkart erweitert";
    case "curated-fallback":
      return isEn ? "Museum Highlight Fallback" : "Kuratierte Museums-Auswahl";
    case "orientation-relaxed":
      return isEn ? "Orientation Filter Relaxed" : "Ausrichtungsfilter gelockert";
    default:
      return null;
  }
}

function buildCuratorialSummary(artwork: ArtworkRecord, isEn: boolean): string {
  if (artwork.description) return artwork.description;
  const parts: string[] = [];
  if (artwork.artistBio) {
    parts.push(`${artwork.artist} (${artwork.artistBio}).`);
  }
  if (artwork.styleOrDept) {
    parts.push(
      isEn
        ? `Collection department: ${artwork.styleOrDept}.`
        : `Sammlungsbereich: ${artwork.styleOrDept}.`
    );
  }
  if (artwork.dimensions) {
    parts.push(isEn ? `Dimensions: ${artwork.dimensions}.` : `Maße: ${artwork.dimensions}.`);
  }
  if (artwork.tags && artwork.tags.length > 0) {
    parts.push(
      isEn
        ? `Themes: ${artwork.tags.join(", ")}.`
        : `Motive: ${artwork.tags.join(", ")}.`
    );
  }
  if (parts.length === 0) {
    parts.push(
      isEn
        ? `Public-domain (CC0 / Open Access) masterpiece from the collection of ${artwork.museumName}.`
        : `Gemeinfreies Meisterwerk (CC0 / Open Access) aus der Sammlung von ${artwork.museumName}.`
    );
  }
  return parts.join(" ");
}

function renderArtworkErrorHtml(
  ctxWidth: number,
  ctxHeight: number,
  lang: AppLanguage,
  reason?: string
): string {
  const isEn = lang === "en";
  const isSmall = Math.min(ctxWidth, ctxHeight) <= 500;
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${ctxWidth}px;
    height: ${ctxHeight}px;
    background: #FFFFFF;
    color: #000000;
    font-family: "Noto Sans", "DejaVu Sans", sans-serif;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: ${isSmall ? 24 : 56}px;
  }
  .notice {
    width: 100%;
    border: 4px double #000000;
    padding: ${isSmall ? 20 : 42}px;
    text-align: left;
  }
  .badge {
    display: inline-block;
    background: #FF0000;
    color: #FFFFFF;
    font-weight: 900;
    font-size: ${isSmall ? 11 : 15}px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    padding: 5px 12px;
    margin-bottom: 18px;
  }
  h1 {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 24 : 44}px;
    font-weight: 900;
    margin-bottom: 14px;
  }
  p {
    font-size: ${isSmall ? 14 : 22}px;
    line-height: 1.45;
  }
  .detail {
    margin-top: 14px;
    font-size: ${isSmall ? 11 : 16}px;
    color: #0000FF;
    font-weight: 700;
  }
</style>
</head>
<body>
  <div class="notice">
    <div class="badge">${isEn ? "Open Access Gallery" : "Kunstgalerie · Hinweis"}</div>
    <h1>${isEn ? "No artwork available right now" : "Aktuell kein Kunstwerk abrufbar"}</h1>
    <p>${
      isEn
        ? "Could not load matching public-domain works from the selected museums. Please check internet connectivity or widen your artist, epoch, or style filters."
        : "Es konnten momentan keine passenden gemeinfreien Werke von den ausgewählten Museen geladen werden. Bitte Internetverbindung prüfen oder Künstler-, Epochen- bzw. Stilfilter etwas weiter fassen."
    }</p>
    ${reason ? `<div class="detail">${escapeHtml(truncateText(reason, 120))}</div>` : ""}
  </div>
</body>
</html>`;
}

interface ImageDimensions {
  width: number;
  height: number;
}

async function measureDataUri(dataUri: string): Promise<ImageDimensions | null> {
  const commaIdx = dataUri.indexOf(",");
  if (commaIdx === -1) return null;
  try {
    const buf = Buffer.from(dataUri.slice(commaIdx + 1), "base64");
    const meta = await sharp(buf).metadata();
    if (meta.width && meta.height && meta.width > 0 && meta.height > 0) {
      return { width: meta.width, height: meta.height };
    }
    return null;
  } catch {
    return null;
  }
}

function fitToBox(
  natural: ImageDimensions | null,
  maxW: number,
  maxH: number
): { w: number; h: number } | null {
  if (!natural) return null;
  const scale = Math.min(maxW / natural.width, maxH / natural.height);
  return {
    w: Math.max(1, Math.round(natural.width * scale)),
    h: Math.max(1, Math.round(natural.height * scale)),
  };
}

function renderArtworkFullbleedHtml(params: {
  width: number;
  height: number;
  lang: AppLanguage;
  artwork: ArtworkRecord;
  imageUri: string;
}): string {
  const { width, height, lang, artwork, imageUri } = params;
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
    overflow: hidden;
  }
  .fullbleed-artwork {
    width: 100%;
    height: 100%;
    display: block;
    object-fit: cover;
    object-position: center;
  }
</style>
</head>
<body>
  <img class="fullbleed-artwork" src="${imageUri}" alt="${escapeHtml(artwork.title)}"/>
</body>
</html>`;
}

function renderGalleryFullHtml(params: {
  width: number;
  height: number;
  lang: AppLanguage;
  artwork: ArtworkRecord;
  imageUri: string;
  imageDims: ImageDimensions | null;
  frameFit: "contain" | "cover";
}): string {
  const { width, height, lang, artwork, imageUri, imageDims, frameFit } = params;
  const isSmall = Math.min(width, height) <= 500;
  const outerPad = isSmall ? 12 : 24;
  const footerH = isSmall ? 34 : 52;
  const stageMaxW = width - outerPad * 2 - 20;
  const stageMaxH = height - outerPad * 2 - footerH - 26;
  const fitted = frameFit === "contain" ? fitToBox(imageDims, stageMaxW, stageMaxH) : null;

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
  .canvas {
    width: 100%;
    height: 100%;
    padding: ${outerPad}px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: ${isSmall ? 8 : 14}px;
  }
  .stage {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .frame-contain {
    border: ${isSmall ? 2 : 4}px solid #000000;
    padding: ${isSmall ? 4 : 8}px;
    background: #FFFFFF;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .frame-contain img {
    display: block;
    ${
      fitted
        ? `width: ${fitted.w}px; height: ${fitted.h}px;`
        : `max-width: ${stageMaxW}px; max-height: ${stageMaxH}px; width: auto; height: auto;`
    }
    object-fit: contain;
  }
  .frame-cover {
    width: 100%;
    height: 100%;
    border: ${isSmall ? 2 : 4}px solid #000000;
    overflow: hidden;
    background: #FFFFFF;
  }
  .frame-cover img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .signature {
    height: ${footerH - 12}px;
    border-top: 2px solid #000000;
    padding-top: ${isSmall ? 5 : 9}px;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 14px;
  }
  .sig-main {
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: ${isSmall ? 12 : 19}px;
    font-weight: 700;
  }
  .sig-title {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-style: italic;
    font-weight: 900;
  }
  .sig-museum {
    flex-shrink: 0;
    font-size: ${isSmall ? 10 : 14}px;
    font-weight: 900;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #0000FF;
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="stage">
      <div class="${frameFit === "cover" ? "frame-cover" : "frame-contain"}">
        <img src="${imageUri}" alt="${escapeHtml(artwork.title)}"/>
      </div>
    </div>
    <footer class="signature">
      <div class="sig-main">
        <span>${escapeHtml(truncateText(artwork.artist, isSmall ? 26 : 44))}</span>
        <span> · </span>
        <span class="sig-title">${escapeHtml(truncateText(artwork.title, isSmall ? 34 : 56))}</span>
        ${artwork.dateDisplay ? `<span> (${escapeHtml(artwork.dateDisplay)})</span>` : ""}
      </div>
      <div class="sig-museum">${escapeHtml(artwork.museumShort)}</div>
    </footer>
  </div>
</body>
</html>`;
}

function renderCatalogCardHtml(params: {
  width: number;
  height: number;
  lang: AppLanguage;
  artwork: ArtworkRecord;
  imageUri: string;
  imageDims: ImageDimensions | null;
  qrSvg: string;
  stylePreset: ArtStylePreset;
  frameFit: "contain" | "cover";
  showDescription: boolean;
  relaxedNote?: string;
}): string {
  const {
    width,
    height,
    lang,
    artwork,
    imageUri,
    imageDims,
    qrSvg,
    stylePreset,
    frameFit,
    showDescription,
    relaxedNote,
  } = params;
  const isEn = lang === "en";
  const isLandscape = width > height;
  const isSmall = Math.min(width, height) <= 500;
  const pad = isSmall ? 16 : 40;
  const innerPad = isSmall ? 12 : 28;
  const innerW = width - pad * 2 - innerPad * 2;
  const innerH = height - pad * 2 - innerPad * 2;

  const imgMaxW = isLandscape
    ? Math.round(innerW * 0.46) - 24
    : innerW - 28;
  const imgMaxH = isLandscape
    ? innerH - (isSmall ? 84 : 136)
    : Math.round(innerH * (isSmall ? 0.38 : 0.49));
  const fitted = frameFit === "contain" ? fitToBox(imageDims, imgMaxW, imgMaxH) : null;

  const styleName = STYLE_LABELS[stylePreset][lang];
  const noteBadge = formatRelaxationBadge(relaxedNote, isEn);
  const bodyCopy = showDescription
    ? truncateText(
        buildCuratorialSummary(artwork, isEn),
        isSmall ? 150 : isLandscape ? 320 : 340
      )
    : "";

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
  .outer {
    width: 100%;
    height: 100%;
    padding: ${pad}px;
  }
  .plate {
    width: 100%;
    height: 100%;
    border: ${isSmall ? 3 : 5}px double #000000;
    padding: ${innerPad}px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: ${isSmall ? 8 : 16}px;
  }
  .top-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    border-bottom: 2px solid #000000;
    padding-bottom: ${isSmall ? 6 : 10}px;
    font-size: ${isSmall ? 10 : 15}px;
    font-weight: 900;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }
  .top-pill {
    background: #0000FF;
    color: #FFFFFF;
    padding: ${isSmall ? "2px 6px" : "4px 12px"};
    font-size: ${isSmall ? 9 : 13}px;
    letter-spacing: 0.08em;
    flex-shrink: 0;
  }
  .main-grid {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: ${isLandscape ? "0.95fr 1.05fr" : "1fr"};
    grid-template-rows: ${isLandscape ? "1fr" : "auto 1fr"};
    gap: ${isSmall ? 10 : 26}px;
    align-items: stretch;
  }
  .art-stage {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 0;
  }
  .art-box {
    border: ${isSmall ? 2 : 3}px solid #000000;
    padding: ${isSmall ? 4 : 8}px;
    background: #FFFFFF;
    ${
      frameFit === "cover"
        ? `width: 100%; height: ${isLandscape ? `${imgMaxH}px` : `${imgMaxH}px`}; overflow: hidden;`
        : "display: inline-flex; align-items: center; justify-content: center;"
    }
  }
  .art-box img {
    display: block;
    ${
      frameFit === "cover"
        ? "width: 100%; height: 100%; object-fit: cover;"
        : fitted
          ? `width: ${fitted.w}px; height: ${fitted.h}px; object-fit: contain;`
          : `max-width: ${imgMaxW}px; max-height: ${imgMaxH}px; width: auto; height: auto; object-fit: contain;`
    }
  }
  .meta-col {
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    gap: ${isSmall ? 6 : 14}px;
    min-height: 0;
  }
  h1 {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 22 : isLandscape ? 38 : 44}px;
    line-height: 1.06;
    font-weight: 900;
  }
  .artist-line {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 14 : isLandscape ? 22 : 25}px;
    font-weight: 700;
    color: #0000FF;
    line-height: 1.2;
  }
  .artist-bio {
    font-size: ${isSmall ? 11 : 16}px;
    font-weight: 700;
    margin-top: 2px;
  }
  .facts-strip {
    display: grid;
    grid-template-columns: repeat(${isSmall ? 2 : 3}, 1fr);
    gap: ${isSmall ? 6 : 12}px;
    border-top: 3px solid #000000;
    border-bottom: 3px solid #000000;
    padding: ${isSmall ? "6px 0" : "11px 0"};
  }
  .fact-k {
    font-size: ${isSmall ? 9 : 13}px;
    font-weight: 900;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .fact-v {
    margin-top: 2px;
    font-size: ${isSmall ? 11 : 17}px;
    font-weight: 700;
    line-height: 1.24;
  }
  .copy {
    font-size: ${isSmall ? 13 : isLandscape ? 20 : 22}px;
    line-height: 1.44;
    text-align: left;
  }
  .footer {
    border-top: 2px solid #000000;
    padding-top: ${isSmall ? 5 : 8}px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    font-size: ${isSmall ? 10 : 14}px;
    font-weight: 700;
  }
  .footer-left {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .note-tag {
    color: #FF0000;
    font-weight: 900;
    font-size: ${isSmall ? 9 : 12}px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .qr svg {
    width: ${isSmall ? 40 : 62}px;
    height: ${isSmall ? 40 : 62}px;
    display: block;
  }
</style>
</head>
<body>
  <div class="outer">
    <div class="plate">
      <header class="top-bar">
        <span>${escapeHtml(artwork.museumName)} · ${escapeHtml(artwork.catalogNumber || artwork.licenseShort)}</span>
        <span class="top-pill">${escapeHtml(styleName)}</span>
      </header>

      <div class="main-grid">
        <div class="art-stage">
          <div class="art-box">
            <img src="${imageUri}" alt="${escapeHtml(artwork.title)}"/>
          </div>
        </div>

        <div class="meta-col">
          <div>
            <h1>${escapeHtml(truncateText(artwork.title, isSmall ? 65 : 95))}</h1>
            <div class="artist-line">${escapeHtml(truncateText(artwork.artist, 65))}</div>
            ${artwork.artistBio ? `<div class="artist-bio">${escapeHtml(truncateText(artwork.artistBio, 65))}</div>` : ""}
          </div>

          <div class="facts-strip">
            <div>
              <div class="fact-k">${isEn ? "Date" : "Jahr / Epoche"}</div>
              <div class="fact-v">${escapeHtml(truncateText(artwork.dateDisplay || "—", 32))}</div>
            </div>
            <div>
              <div class="fact-k">${isEn ? "Medium" : "Technik"}</div>
              <div class="fact-v">${escapeHtml(truncateText(artwork.medium || "Fine Art", 42))}</div>
            </div>
            ${
              !isSmall
                ? `<div>
                    <div class="fact-k">${isEn ? "Rights / License" : "Rechte / Lizenz"}</div>
                    <div class="fact-v">${escapeHtml(truncateText(artwork.licenseLabel, 44))}</div>
                  </div>`
                : ""
            }
          </div>

          ${bodyCopy ? `<p class="copy">${escapeHtml(bodyCopy)}</p>` : ""}
        </div>
      </div>

      <footer class="footer">
        <div class="footer-left">
          <span>${isEn ? `OpenPaper Hub · Fine Art Gallery` : `OpenPaper Hub · Kunstgalerie`} · ${escapeHtml(artwork.museumShort)}</span>
          ${noteBadge ? `<span class="note-tag">${escapeHtml(noteBadge)}</span>` : ""}
        </div>
        ${qrSvg ? `<div class="qr">${qrSvg}</div>` : `<span>${escapeHtml(artwork.licenseLabel)}</span>`}
      </footer>
    </div>
  </div>
</body>
</html>`;
}

function renderMuseumPlaqueHtml(params: {
  width: number;
  height: number;
  lang: AppLanguage;
  artwork: ArtworkRecord;
  imageUri: string;
  imageDims: ImageDimensions | null;
  qrSvg: string;
  frameFit: "contain" | "cover";
  showDescription: boolean;
  relaxedNote?: string;
}): string {
  const {
    width,
    height,
    lang,
    artwork,
    imageUri,
    imageDims,
    qrSvg,
    frameFit,
    showDescription,
    relaxedNote,
  } = params;
  const isEn = lang === "en";
  const isLandscape = width > height;
  const isSmall = Math.min(width, height) <= 500;
  const pad = isSmall ? 14 : 36;
  const frameInnerPad = isSmall ? 10 : 24;
  const innerW = width - pad * 2 - frameInnerPad * 2;
  const innerH = height - pad * 2 - frameInnerPad * 2;

  // Compute artwork stage dimensions while reserving plaque space cleanly
  const hasDesc = showDescription && Boolean(artwork.description);
  const plaqueReserveH = isSmall ? (hasDesc ? 158 : 126) : hasDesc ? 290 : 215;
  const stageMaxW = isLandscape ? Math.round(innerW * (isSmall ? 0.56 : 0.62)) - 26 : innerW - 24;
  const stageMaxH = isLandscape ? innerH - 24 : innerH - plaqueReserveH - 26;
  const fitted = frameFit === "contain" ? fitToBox(imageDims, stageMaxW, stageMaxH) : null;

  const descText =
    hasDesc && artwork.description
      ? truncateText(
          artwork.description,
          isSmall ? (isLandscape ? 200 : 115) : isLandscape ? 240 : 220
        )
      : "";
  const noteBadge = formatRelaxationBadge(relaxedNote, isEn);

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
  .outer {
    width: 100%;
    height: 100%;
    padding: ${pad}px;
  }
  .gallery-wall {
    width: 100%;
    height: 100%;
    border: ${isSmall ? 2 : 4}px double #000000;
    padding: ${frameInnerPad}px;
    display: ${isLandscape ? "grid" : "flex"};
    ${
      isLandscape
        ? `grid-template-columns: ${isSmall ? "1.35fr 1fr" : "1.62fr 1fr"}; gap: ${isSmall ? 14 : 30}px; align-items: stretch;`
        : `flex-direction: column; justify-content: space-between; gap: ${isSmall ? 10 : 20}px;`
    }
  }
  .stage {
    flex: 1;
    min-height: 0;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .art-frame {
    border: ${isSmall ? 2 : 4}px solid #000000;
    padding: ${isSmall ? 4 : 8}px;
    background: #FFFFFF;
    ${
      frameFit === "cover"
        ? `width: ${stageMaxW}px; height: ${stageMaxH}px; overflow: hidden;`
        : "display: inline-flex; align-items: center; justify-content: center;"
    }
  }
  .art-frame img {
    display: block;
    ${
      frameFit === "cover"
        ? "width: 100%; height: 100%; object-fit: cover;"
        : fitted
          ? `width: ${fitted.w}px; height: ${fitted.h}px; object-fit: contain;`
          : `max-width: ${stageMaxW}px; max-height: ${stageMaxH}px; width: auto; height: auto; object-fit: contain;`
    }
  }
  .plaque {
    ${
      isLandscape
        ? `border-left: 3px solid #000000; padding-left: ${isSmall ? 12 : 24}px; display: flex; flex-direction: column; justify-content: space-between;`
        : `border-top: 3px solid #000000; padding-top: ${isSmall ? 8 : 16}px; display: flex; justify-content: space-between; align-items: flex-end; gap: ${isSmall ? 10 : 22}px;`
    }
    min-width: 0;
  }
  .plaque-body {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: ${isSmall ? 4 : 8}px;
  }
  .kicker-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: ${isSmall ? 6 : 10}px;
  }
  .museum-pill {
    background: #000000;
    color: #FFFFFF;
    padding: ${isSmall ? "2px 6px" : "3px 10px"};
    font-size: ${isSmall ? 9 : 13}px;
    font-weight: 900;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .date-pill {
    font-size: ${isSmall ? 10 : 15}px;
    font-weight: 900;
    letter-spacing: 0.04em;
  }
  .title {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? (isLandscape ? 19 : 21) : isLandscape ? 32 : 38}px;
    line-height: 1.08;
    font-weight: 900;
  }
  .artist {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 13 : isLandscape ? 21 : 24}px;
    font-weight: 700;
    color: #0000FF;
    line-height: 1.2;
  }
  .medium {
    font-size: ${isSmall ? 11 : 17}px;
    font-weight: 700;
    line-height: 1.28;
  }
  .desc {
    font-size: ${isSmall ? 11 : 17}px;
    line-height: 1.4;
    text-align: left;
  }
  .plaque-aside {
    ${
      isLandscape
        ? "display: flex; justify-content: space-between; align-items: flex-end; gap: 10px; border-top: 2px solid #000000; padding-top: 10px; margin-top: 8px;"
        : "flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 6px;"
    }
  }
  .catalog-tag {
    font-size: ${isSmall ? 9 : 13}px;
    font-weight: 700;
    letter-spacing: 0.04em;
  }
  .relaxed-tag {
    font-size: ${isSmall ? 9 : 11}px;
    font-weight: 900;
    color: #FF0000;
    text-transform: uppercase;
  }
  .qr {
    border: 2px solid #000000;
    padding: 3px;
    background: #FFFFFF;
  }
  .qr svg {
    width: ${isSmall ? 42 : 70}px;
    height: ${isSmall ? 42 : 70}px;
    display: block;
  }
</style>
</head>
<body>
  <div class="outer">
    <div class="gallery-wall">
      <div class="stage">
        <div class="art-frame">
          <img src="${imageUri}" alt="${escapeHtml(artwork.title)}"/>
        </div>
      </div>

      <section class="plaque">
        <div class="plaque-body">
          <div class="kicker-row">
            <span class="museum-pill">${escapeHtml(artwork.museumShort)}</span>
            ${artwork.dateDisplay ? `<span class="date-pill">${escapeHtml(artwork.dateDisplay)}</span>` : ""}
          </div>
          <h1 class="title">${escapeHtml(truncateText(artwork.title, isSmall ? 56 : 86))}</h1>
          <div class="artist">
            ${escapeHtml(truncateText(artwork.artist, 60))}${
              artwork.artistBio && !isSmall ? ` · ${escapeHtml(truncateText(artwork.artistBio, 38))}` : ""
            }
          </div>
          ${
            artwork.medium || artwork.dimensions
              ? `<div class="medium">${escapeHtml(
                  truncateText(
                    [artwork.medium, artwork.dimensions].filter(Boolean).join(" · "),
                    isSmall ? 52 : 90
                  )
                )}</div>`
              : ""
          }
          ${descText ? `<p class="desc">${escapeHtml(descText)}</p>` : ""}
        </div>

        <div class="plaque-aside">
          <div>
            ${
              artwork.catalogNumber
                ? `<div class="catalog-tag">${escapeHtml(artwork.licenseShort)} · ${escapeHtml(truncateText(artwork.catalogNumber, 24))}</div>`
                : `<div class="catalog-tag">${escapeHtml(artwork.licenseShort)}</div>`
            }
            ${noteBadge ? `<div class="relaxed-tag">${escapeHtml(noteBadge)}</div>` : ""}
          </div>
          ${qrSvg ? `<div class="qr">${qrSvg}</div>` : ""}
        </div>
      </section>
    </div>
  </div>
</body>
</html>`;
}

function renderUnsplashSetupNoticeHtml(
  ctxWidth: number,
  ctxHeight: number,
  lang: AppLanguage
): string {
  const isEn = lang === "en";
  const isSmall = Math.min(ctxWidth, ctxHeight) <= 500;
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${ctxWidth}px;
    height: ${ctxHeight}px;
    background: #FFFFFF;
    color: #000000;
    font-family: "Noto Sans", "DejaVu Sans", sans-serif;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: ${isSmall ? 24 : 56}px;
  }
  .notice {
    width: 100%;
    border: 4px solid #000000;
    padding: ${isSmall ? 20 : 42}px;
    text-align: left;
  }
  .badge {
    display: inline-block;
    background: #0000FF;
    color: #FFFFFF;
    font-weight: 900;
    font-size: ${isSmall ? 11 : 15}px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    padding: 5px 12px;
    margin-bottom: 18px;
  }
  h1 {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 22 : 40}px;
    font-weight: 900;
    margin-bottom: 14px;
  }
  p {
    font-size: ${isSmall ? 14 : 21}px;
    line-height: 1.48;
  }
</style>
</head>
<body>
  <div class="notice">
    <div class="badge">${isEn ? "Unsplash Setup" : "Unsplash einrichten"}</div>
    <h1>${isEn ? "Add Unsplash Access Key" : "Unsplash Access Key hinterlegen"}</h1>
    <p>${
      isEn
        ? "Create a free Developer Access Key at unsplash.com/developers and paste it into the “Unsplash Photo Art (optional)” field — or choose “Modern Art Mix” / “Openverse” / “Generative Studio” for keyless curation."
        : "Erstelle kostenlos einen Developer Access Key unter unsplash.com/developers und trage ihn im Bereich „Unsplash Fotokunst (optional)“ ein — oder wähle „Moderner Kunst-Mix“, „Openverse“ bzw. das „Generativ-Studio“ ohne API-Key."
    }</p>
  </div>
</body>
</html>`;
}

export const artgalleryPlugin: OpenPaperPlugin<ArtGalleryConfig> = {
  manifest: {
    id: "artgallery",
    name: "Kunstgalerie (Moderne & Museen)",
    description:
      "Kuratiert moderne Kunst, Bauhaus, zeitgenössische Fotokunst, das eingebaute Spectra-6 Generativ-Studio und offene Museumsschätze (CMA, Openverse CC0, Met NY, Rijksmuseum, V&A, optional Unsplash).",
    category: "media",
    icon: "Landmark",
    recommendedPreset: "editorial-hybrid",
    supportsSync: false,
    groups: [
      { id: "collection", label: "Sammlung & Stil" },
      { id: "display", label: "Darstellung & Rahmen" },
      {
        id: "filters",
        label: "Feinfilter & Bildqualität",
        description: "Künstler, Motiv-Stichwörter, Anti-Rahmen-Filter & Epochen eingrenzen.",
        collapsible: true,
      },
      {
        id: "unsplashApi",
        label: "Unsplash Fotokunst (optional)",
        description:
          "Mit kostenlosem Access Key (unsplash.com/developers) lädt die Galerie zusätzlich hochauflösende Fotokunst der 2020er. Der Key wird verschlüsselt gespeichert.",
        collapsible: true,
        activeKeys: ["unsplashAccessKey"],
      },
    ],
    fields: [
      {
        key: "source",
        label: "Kunst-Quelle",
        type: "select",
        group: "collection",
        width: "half",
        defaultValue: "modern-mix",
        options: [
          {
            value: "modern-mix",
            label: "Moderner Kunst-Mix (Openverse CC0, CMA, Generativ-Studio · Empfohlen)",
          },
          {
            value: "generative",
            label: "OpenPaper Generativ-Studio (Bauhaus · Op-Art · 100 % Offline CC0)",
          },
          {
            value: "openverse",
            label: "Openverse Kuratiert (Rawpixel & StockSnap · CC0 Moderne & Foto)",
          },
          {
            value: "cma",
            label: "Cleveland Museum of Art (CC0 · Moderne & Design)",
          },
          {
            value: "unsplash",
            label: "Unsplash Fotokunst & Design (Zeitgenössisch · mit Key)",
          },
          {
            value: "all",
            label: "Alles kombiniert (Moderne, Klassik & Generativ-Studio)",
          },
          {
            value: "met",
            label: "The Metropolitan Museum of Art (New York · CC0)",
          },
          {
            value: "rijksmuseum",
            label: "Rijksmuseum (Amsterdam · CC0)",
          },
          {
            value: "vam",
            label: "Victoria and Albert Museum (London · Nichtkommerziell)",
          },
        ],
      },
      {
        key: "stylePreset",
        label: "Stilrichtung & Thema",
        type: "select",
        group: "collection",
        width: "half",
        visibleWhen: [{ field: "source", notEquals: "generative" }],
        defaultValue: "modern-curated",
        options: [
          { value: "modern-curated", label: "Kuratiert Modern (Abstrakt, Bauhaus & Fotokunst)" },
          { value: "bauhaus-geometric", label: "Bauhaus & Konstruktivismus (Kandinsky, Mondrian)" },
          { value: "modern-abstract", label: "Moderne & Abstrakte Malerei" },
          { value: "midcentury-minimal", label: "Mid-Century Modern & Minimalismus" },
          { value: "contemporary-photo", label: "Moderne Architektur & Fotokunst" },
          { value: "street-pop", label: "Street Art, Murals & Pop Grafik" },
          { value: "posters-artdeco", label: "Art Deco & Ausstellungsplakate" },
          { value: "ukiyo-e", label: "Japanische Holzschnitte (Ukiyo-e / Hokusai)" },
          { value: "still-life-botanical", label: "Botanik & Moderne Pflanzenkunst" },
          { value: "maritime-nature", label: "Meer, Landschaft & Natur" },
          { value: "impressionism", label: "Impressionismus (Monet, Degas, Renoir…)" },
          { value: "romanticism", label: "Romantik & Landschaftsmalerei" },
          { value: "baroque-dutch", label: "Niederländische Meister & Barock (Rembrandt, Vermeer)" },
          { value: "renaissance", label: "Renaissance" },
          { value: "portraits", label: "Porträts & Figurenstudien" },
          { value: "classical-ancient", label: "Antike & Klassische Kunst" },
          { value: "art-nouveau", label: "Jugendstil & Historische Plakate (Mucha…)" },
          { value: "all", label: "Alle Stile (Gemischt)" },
        ],
      },
      {
        key: "generativeStyle",
        label: "Generativ-Stil (Spectra-6 Studio)",
        type: "select",
        group: "collection",
        width: "half",
        visibleWhen: [{ field: "source", in: ["generative", "modern-mix", "all"] }],
        defaultValue: "all",
        options: [
          { value: "all", label: "Alle Studio-Stile gemischt" },
          { value: "bauhaus", label: "Bauhaus & Konstruktivismus" },
          { value: "mondrian", label: "De Stijl / Mondrian-Raster" },
          { value: "midcentury", label: "Mid-Century Modern & Matisse Cut-Outs" },
          { value: "swiss-poster", label: "Schweizer Grafik & Ausstellungsplakat" },
          { value: "color-field", label: "Color Field & Minimalismus" },
          { value: "op-art", label: "Op-Art & Kinetische Geometrie" },
        ],
      },
      {
        key: "selectionMode",
        label: "Wechsel-Rhythmus",
        type: "select",
        group: "collection",
        width: "half",
        defaultValue: "daily",
        options: [
          { value: "daily", label: "Täglich ein neues Werk (Kunstwerk des Tages)" },
          { value: "rotate", label: "Bei jedem Abruf wechseln (ohne direkte Wiederholung)" },
        ],
      },
      {
        key: "layoutStyle",
        label: "Galerie-Darstellung",
        type: "select",
        group: "display",
        width: "full",
        defaultValue: "artwork-fullbleed",
        options: [
          { value: "artwork-fullbleed", label: "Pures Kunstwerk (Randlos · Vollflächig · Empfohlen)" },
          { value: "gallery-full", label: "Maximales Kunstwerk (Dezente Signaturzeile)" },
          { value: "museum-plaque", label: "Museums-Ausstellung (Gemälde + Plakette)" },
          { value: "catalog-card", label: "Kunst-Katalogseite (Bild + Steckbrief & Beschreibung)" },
        ],
      },
      {
        key: "frameFit",
        label: "Bildausschnitt",
        type: "select",
        group: "display",
        width: "full",
        visibleWhen: [{ field: "layoutStyle", notEquals: "artwork-fullbleed" }],
        defaultValue: "contain",
        options: [
          { value: "contain", label: "Komplett unbeschnitten im Museumsrahmen (Empfohlen)" },
          { value: "cover", label: "Rahmen flächig ausfüllen (Beschnitt möglich)" },
        ],
      },
      {
        key: "showDescription",
        label: "Kurze Museumsbeschreibung / Kontext einblenden",
        type: "boolean",
        group: "display",
        width: "half",
        visibleWhen: [{ field: "layoutStyle", in: ["museum-plaque", "catalog-card"] }],
        defaultValue: true,
      },
      {
        key: "showQrCode",
        label: "QR-Code zum Original-Eintrag anzeigen",
        type: "boolean",
        group: "display",
        width: "half",
        visibleWhen: [{ field: "layoutStyle", in: ["museum-plaque", "catalog-card"] }],
        defaultValue: true,
      },
      {
        key: "artworkType",
        label: "Werkart / Medium",
        type: "select",
        group: "filters",
        width: "half",
        visibleWhen: [{ field: "source", notIn: ["generative", "unsplash"] }],
        defaultValue: "all",
        options: [
          { value: "all", label: "Alle Werkarten (Empfohlen für Moderne)" },
          { value: "paintings", label: "Gemälde (Öl, Aquarell, Leinwand)" },
          { value: "prints-drawings", label: "Zeichnungen, Radierungen & Holzschnitte" },
          { value: "posters-graphic", label: "Plakate, Grafik & Lithografien" },
          { value: "photography", label: "Fotografie" },
        ],
      },
      {
        key: "epoch",
        label: "Zeitraum / Epoche",
        type: "select",
        group: "filters",
        width: "half",
        visibleWhen: [{ field: "source", notIn: ["generative", "unsplash", "openverse"] }],
        defaultValue: "all",
        options: [
          { value: "all", label: "Alle Epochen (Stilgesteuert)" },
          { value: "after-1910", label: "Ab 1910 (Moderne & Gegenwart)" },
          { value: "1850-1910", label: "1850 – 1910 (Impressionismus & Jugendstil)" },
          { value: "1700-1850", label: "1700 – 1850 (Klassizismus & Romantik)" },
          { value: "1500-1700", label: "1500 – 1700 (Renaissance & Barock)" },
          { value: "before-1500", label: "Vor 1500 (Antike & Mittelalter)" },
        ],
      },
      {
        key: "artistQuery",
        label: "Künstler-Filter (optional)",
        type: "text",
        group: "filters",
        width: "half",
        visibleWhen: [{ field: "source", notIn: ["generative", "unsplash"] }],
        defaultValue: "",
        placeholder: "z. B. Kandinsky, Mondrian, Klee, Mucha, Klimt, Hokusai",
        description:
          "Mehrere Künstlernamen mit Komma trennen. Leer lassen für maximale Vielfalt im gewählten Stil.",
      },
      {
        key: "searchQuery",
        label: "Motiv / Stichwort (optional)",
        type: "text",
        group: "filters",
        width: "half",
        visibleWhen: [{ field: "source", notEquals: "generative" }],
        defaultValue: "",
        placeholder: "z. B. bauhaus, geometric, minimalist architecture, ocean",
        description:
          "Englische Begriffe liefern bei allen internationalen Museen und Openverse die besten Treffer.",
      },
      {
        key: "orientationFilter",
        label: "Ausrichtungsfilter (Hoch-/Querformat)",
        type: "select",
        group: "filters",
        width: "half",
        visibleWhen: [{ field: "source", notEquals: "generative" }],
        defaultValue: "prefer-matching",
        options: [
          { value: "prefer-matching", label: "Passend zum Rahmen bevorzugen (Hoch-/Querformat)" },
          { value: "only-matching", label: "Nur passende Ausrichtung zulassen" },
          { value: "all", label: "Alle Formate zeigen" },
        ],
      },
      {
        key: "studioBorderFilter",
        label: "Anti-„Rahmen-im-Rahmen“-Filter aktiv",
        type: "boolean",
        group: "filters",
        width: "half",
        visibleWhen: [{ field: "source", notEquals: "generative" }],
        defaultValue: true,
        description:
          "Erkennt automatisch abfotografierte Bilderrahmen vor dunklem Museums-Hintergrund sowie Miniaturen und überspringt sie.",
      },
      {
        key: "highlightsOnly",
        label: "Museums-Highlights & Meisterwerke bevorzugen",
        type: "boolean",
        group: "filters",
        width: "full",
        visibleWhen: [{ field: "source", in: ["all", "modern-mix", "met", "rijksmuseum", "vam", "cma"] }],
        defaultValue: true,
        description: "Lockert sich automatisch, falls eine enge Filter-Kombi sonst keinen Treffer hat.",
      },
      {
        key: "unsplashAccessKey",
        label: "Unsplash Access Key (optional, verschlüsselt)",
        type: "secret",
        group: "unsplashApi",
        width: "full",
        visibleWhen: [{ field: "source", in: ["unsplash", "modern-mix", "all"] }],
        defaultValue: "",
        placeholder: "Leer lassen für reine CC0/Museum-Quellen ohne Key",
        description:
          "Kostenloser Key von unsplash.com/developers (50 Anfragen/Std). Wird nie unverschlüsselt gespeichert oder in Caches geschrieben.",
      },
    ],
  },
  configSchema: ArtGalleryConfigSchema,
  defaultConfig: ArtGalleryConfigSchema.parse({}),

  async render(ctx) {
    const lang = ctx.language;
    const recentIds = Array.isArray(ctx.state.recentArtworkIds)
      ? ctx.state.recentArtworkIds.filter((x): x is string => typeof x === "string")
      : [];
    const currentGenCounter =
      typeof ctx.state.generativeCounter === "number" && Number.isFinite(ctx.state.generativeCounter)
        ? ctx.state.generativeCounter
        : 0;

    const result = await fetchArtworkForConfig(ctx.config, {
      pluginCacheDir: ctx.pluginCacheDir,
      orientation: ctx.orientation,
      timezone: ctx.timezone,
      recentIds,
      generativeCounter: currentGenCounter,
    });

    if (!result.artwork) {
      if (result.errorReason === "unsplash-key-missing") {
        return {
          kind: "html",
          html: renderUnsplashSetupNoticeHtml(ctx.logicalWidth, ctx.logicalHeight, lang),
          meta: {
            error: true,
            errorReason: "unsplash-key-missing",
          },
        };
      }
      return {
        kind: "html",
        html: renderArtworkErrorHtml(ctx.logicalWidth, ctx.logicalHeight, lang, result.errorReason),
        meta: {
          error: true,
          errorReason: result.errorReason ?? "no-artwork",
        },
      };
    }

    const candidates = [result.artwork, ...result.fallbackCandidates].slice(0, 4);
    const isSmall = Math.min(ctx.logicalWidth, ctx.logicalHeight) <= 500;
    const isFullbleed = ctx.config.layoutStyle === "artwork-fullbleed";
    const maxW = isFullbleed
      ? Math.round(ctx.logicalWidth * 1.25)
      : Math.max(ctx.logicalWidth, ctx.logicalHeight, 1200);
    const maxH = isFullbleed
      ? Math.round(ctx.logicalHeight * 1.25)
      : Math.max(ctx.logicalWidth, ctx.logicalHeight, 1200);

    let chosenArtwork: ArtworkRecord | null = null;
    let chosenImageUri: string | null = null;
    let chosenPngBuffer: Buffer | null = null;
    let backupPick: { artwork: ArtworkRecord; imageUri: string } | null = null;
    const skippedIds: string[] = [];

    for (const cand of candidates) {
      if (cand.source === "generative" && cand.generativeSpec) {
        const genW = isFullbleed ? ctx.logicalWidth : Math.min(ctx.logicalWidth, 1200);
        const genH = isFullbleed ? ctx.logicalHeight : Math.min(ctx.logicalHeight, 1600);
        const gen = await renderGenerativeArtwork({
          style: cand.generativeSpec.style,
          seed: cand.generativeSpec.seed,
          editionNumber: cand.generativeSpec.editionNumber,
          width: genW,
          height: genH,
          language: lang,
        });
        chosenArtwork = {
          ...cand,
          title: gen.title,
          description: gen.subtitle,
          styleOrDept: gen.movementLabel,
        };
        chosenImageUri = gen.dataUri;
        chosenPngBuffer = gen.pngBuffer;
        break;
      }

      const uri = await fetchImageAsDataUri(cand.imageUrl, {
        maxWidth: maxW,
        maxHeight: maxH,
        cacheRoot: ctx.pluginCacheDir,
        cacheKey: isFullbleed
          ? `art-img-fb-${cand.id}-${ctx.logicalWidth}x${ctx.logicalHeight}`
          : `art-img-${cand.id}`,
        timeoutMs: 15_000,
      });
      if (!uri) continue;

      if (ctx.config.studioBorderFilter) {
        const commaIdx = uri.indexOf(",");
        if (commaIdx !== -1) {
          const imgBuf = Buffer.from(uri.slice(commaIdx + 1), "base64");
          if (await hasDarkMuseumStudioBackdrop(imgBuf)) {
            skippedIds.push(cand.id);
            if (!backupPick) {
              backupPick = { artwork: cand, imageUri: uri };
            }
            continue;
          }
        }
      }

      chosenArtwork = cand;
      chosenImageUri = uri;
      break;
    }

    if (!chosenArtwork && backupPick) {
      chosenArtwork = backupPick.artwork;
      chosenImageUri = backupPick.imageUri;
    }

    if (!chosenArtwork || !chosenImageUri) {
      return {
        kind: "html",
        html: renderArtworkErrorHtml(
          ctx.logicalWidth,
          ctx.logicalHeight,
          lang,
          `${result.artwork.museumShort}: image download unavailable`
        ),
        meta: {
          error: true,
          artworkId: result.artwork.id,
          source: result.artwork.source,
          errorReason: "image-fetch-failed",
        },
      };
    }

    const nextGenCounter =
      ctx.config.selectionMode === "rotate" ? currentGenCounter + 1 : currentGenCounter;
    if (ctx.config.selectionMode === "rotate") {
      const mergedRecent = Array.from(
        new Set([
          ...result.nextRecentIds.filter((id) => id !== result.artwork!.id),
          ...skippedIds,
          chosenArtwork.id,
        ])
      ).slice(-30);
      ctx.updateState({
        recentArtworkIds: mergedRecent,
        lastArtworkId: chosenArtwork.id,
        generativeCounter: nextGenCounter,
      });
    } else if (ctx.state.lastArtworkId !== chosenArtwork.id) {
      ctx.updateState({ lastArtworkId: chosenArtwork.id });
    }

    // Generative Studio in borderless full-bleed returns raw Spectra-6 PNG directly (zero Chromium)
    if (isFullbleed && chosenArtwork.source === "generative" && chosenPngBuffer) {
      return {
        kind: "image",
        buffer: chosenPngBuffer,
        fit: "cover",
        meta: {
          artworkId: chosenArtwork.id,
          source: chosenArtwork.source,
          museumName: chosenArtwork.museumName,
          title: chosenArtwork.title,
          artist: chosenArtwork.artist,
          dateDisplay: chosenArtwork.dateDisplay,
          aspectRatio: chosenArtwork.aspectRatio,
          layoutStyle: ctx.config.layoutStyle,
          candidateCount: result.candidateCount,
          relaxedNote: result.relaxedNote,
        },
      };
    }

    const qrSvg =
      ctx.config.showQrCode &&
      chosenArtwork.museumUrl &&
      ctx.config.layoutStyle !== "gallery-full" &&
      ctx.config.layoutStyle !== "artwork-fullbleed"
        ? await generateQrSvg(chosenArtwork.museumUrl).catch(() => "")
        : "";

    let html: string;
    if (ctx.config.layoutStyle === "artwork-fullbleed") {
      html = renderArtworkFullbleedHtml({
        width: ctx.logicalWidth,
        height: ctx.logicalHeight,
        lang,
        artwork: chosenArtwork,
        imageUri: chosenImageUri,
      });
    } else if (ctx.config.layoutStyle === "gallery-full") {
      const imageDims = await measureDataUri(chosenImageUri);
      html = renderGalleryFullHtml({
        width: ctx.logicalWidth,
        height: ctx.logicalHeight,
        lang,
        artwork: chosenArtwork,
        imageUri: chosenImageUri,
        imageDims,
        frameFit: ctx.config.frameFit,
      });
    } else if (ctx.config.layoutStyle === "catalog-card") {
      const imageDims = await measureDataUri(chosenImageUri);
      html = renderCatalogCardHtml({
        width: ctx.logicalWidth,
        height: ctx.logicalHeight,
        lang,
        artwork: chosenArtwork,
        imageUri: chosenImageUri,
        imageDims,
        qrSvg: isSmall && ctx.logicalWidth < 600 ? "" : qrSvg,
        stylePreset: ctx.config.stylePreset,
        frameFit: ctx.config.frameFit,
        showDescription: ctx.config.showDescription,
        relaxedNote: result.relaxedNote,
      });
    } else {
      const imageDims = await measureDataUri(chosenImageUri);
      html = renderMuseumPlaqueHtml({
        width: ctx.logicalWidth,
        height: ctx.logicalHeight,
        lang,
        artwork: chosenArtwork,
        imageUri: chosenImageUri,
        imageDims,
        qrSvg,
        frameFit: ctx.config.frameFit,
        showDescription: ctx.config.showDescription,
        relaxedNote: result.relaxedNote,
      });
    }

    return {
      kind: "html",
      html,
      meta: {
        artworkId: chosenArtwork.id,
        source: chosenArtwork.source,
        museumName: chosenArtwork.museumName,
        title: chosenArtwork.title,
        artist: chosenArtwork.artist,
        dateDisplay: chosenArtwork.dateDisplay,
        aspectRatio: chosenArtwork.aspectRatio,
        layoutStyle: ctx.config.layoutStyle,
        candidateCount: result.candidateCount,
        relaxedNote: result.relaxedNote,
        skippedStudioBorders: skippedIds.length,
      },
    };
  },
};
