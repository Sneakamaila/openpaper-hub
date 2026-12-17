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

export const ArtGalleryConfigSchema = z.object({
  source: z.enum(["all", "met", "rijksmuseum", "vam"]).default("all"),
  stylePreset: z
    .enum([
      "all",
      "impressionism",
      "renaissance",
      "baroque-dutch",
      "romanticism",
      "ukiyo-e",
      "art-nouveau",
      "modern-abstract",
      "portraits",
      "still-life-botanical",
      "maritime-nature",
      "classical-ancient",
    ])
    .default("all"),
  artworkType: z
    .enum(["paintings", "prints-drawings", "posters-graphic", "photography", "all"])
    .default("paintings"),
  epoch: z
    .enum(["all", "before-1500", "1500-1700", "1700-1850", "1850-1910", "after-1910"])
    .default("all"),
  artistQuery: z.string().default(""),
  searchQuery: z.string().default(""),
  highlightsOnly: z.boolean().default(true),
  orientationFilter: z.enum(["prefer-matching", "only-matching", "all"]).default("prefer-matching"),
  selectionMode: z.enum(["daily", "rotate"]).default("daily"),
  layoutStyle: z
    .enum(["museum-plaque", "gallery-full", "catalog-card", "artwork-fullbleed"])
    .default("museum-plaque"),
  frameFit: z.enum(["contain", "cover"]).default("contain"),
  showDescription: z.boolean().default(true),
  showQrCode: z.boolean().default(true),
});

export type ArtGalleryConfig = z.infer<typeof ArtGalleryConfigSchema>;

const STYLE_LABELS: Record<ArtStylePreset, { de: string; en: string }> = {
  all: { de: "Alle Stile", en: "All Styles" },
  impressionism: { de: "Impressionismus", en: "Impressionism" },
  renaissance: { de: "Renaissance", en: "Renaissance" },
  "baroque-dutch": { de: "Niederländische Meister & Barock", en: "Dutch Golden Age & Baroque" },
  romanticism: { de: "Romantik & Landschaft", en: "Romanticism & Landscape" },
  "ukiyo-e": { de: "Japanische Holzschnitte", en: "Japanese Woodblock Prints" },
  "art-nouveau": { de: "Jugendstil & Plakatkunst", en: "Art Nouveau & Posters" },
  "modern-abstract": { de: "Moderne & Abstrakt", en: "Modern & Abstract" },
  portraits: { de: "Porträts", en: "Portraits" },
  "still-life-botanical": { de: "Stillleben & Botanik", en: "Still Life & Botanical" },
  "maritime-nature": { de: "Meer & Natur", en: "Maritime & Nature" },
  "classical-ancient": { de: "Antike & Klassik", en: "Antiquity & Classical" },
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

export const artgalleryPlugin: OpenPaperPlugin<ArtGalleryConfig> = {
  manifest: {
    id: "artgallery",
    name: "Kunstgalerie (Museen)",
    description:
      "Freie Meisterwerke vom Metropolitan Museum (NY · CC0), Rijksmuseum (Amsterdam · CC0) und V&A (London · Nichtkommerziell) — ohne API-Key, mit Stil-, Künstler-, Epochen- & Ausrichtungsfilter.",
    category: "media",
    icon: "Landmark",
    recommendedPreset: "editorial-hybrid",
    supportsSync: false,
    groups: [
      { id: "collection", label: "Sammlung & Stil" },
      { id: "display", label: "Darstellung & Rahmen" },
      {
        id: "filters",
        label: "Feinfilter & Suche",
        description: "Künstler, Motiv-Stichwörter, Highlights und Formatauswahl eingrenzen.",
        collapsible: true,
      },
    ],
    fields: [
      {
        key: "source",
        label: "Museums-Quelle (Open Access)",
        type: "select",
        group: "collection",
        width: "half",
        defaultValue: "all",
        options: [
          { value: "all", label: "Alle Museen kombiniert (Met NY, Rijksmuseum, V&A London)" },
          { value: "met", label: "The Metropolitan Museum of Art (New York · CC0)" },
          { value: "rijksmuseum", label: "Rijksmuseum (Amsterdam · CC0)" },
          { value: "vam", label: "Victoria and Albert Museum (London · Nichtkommerziell)" },
        ],
      },
      {
        key: "stylePreset",
        label: "Stilrichtung & Sammlungsschwerpunkt",
        type: "select",
        group: "collection",
        width: "half",
        defaultValue: "all",
        options: [
          { value: "all", label: "Alle Stile (Kuratiert)" },
          { value: "impressionism", label: "Impressionismus (Monet, Degas, Renoir…)" },
          { value: "renaissance", label: "Renaissance" },
          { value: "baroque-dutch", label: "Niederländische Meister & Barock (Rembrandt, Vermeer)" },
          { value: "romanticism", label: "Romantik & Landschaftsmalerei" },
          { value: "ukiyo-e", label: "Japanische Holzschnitte (Ukiyo-e / Hokusai)" },
          { value: "art-nouveau", label: "Jugendstil & Plakatkunst (Mucha…)" },
          { value: "modern-abstract", label: "Moderne & Frühe Abstraktion" },
          { value: "portraits", label: "Porträts & Figurenstudien" },
          { value: "still-life-botanical", label: "Stillleben & Botanische Kunst" },
          { value: "maritime-nature", label: "Meer, Küste & Natur" },
          { value: "classical-ancient", label: "Antike & Klassische Kunst" },
        ],
      },
      {
        key: "artworkType",
        label: "Werkart / Medium",
        type: "select",
        group: "collection",
        width: "half",
        defaultValue: "paintings",
        options: [
          { value: "paintings", label: "Gemälde (Öl, Aquarell, Leinwand)" },
          { value: "prints-drawings", label: "Zeichnungen, Radierungen & Holzschnitte" },
          { value: "posters-graphic", label: "Historische Plakate & Grafik" },
          { value: "photography", label: "Historische Fotografie" },
          { value: "all", label: "Alle Werkarten" },
        ],
      },
      {
        key: "epoch",
        label: "Zeitraum / Epoche",
        type: "select",
        group: "collection",
        width: "half",
        defaultValue: "all",
        options: [
          { value: "all", label: "Alle Epochen" },
          { value: "before-1500", label: "Vor 1500 (Antike & Mittelalter)" },
          { value: "1500-1700", label: "1500 – 1700 (Renaissance & Barock)" },
          { value: "1700-1850", label: "1700 – 1850 (Klassizismus & Romantik)" },
          { value: "1850-1910", label: "1850 – 1910 (Impressionismus & Jugendstil)" },
          { value: "after-1910", label: "Ab 1910 (Frühe Moderne, CC0)" },
        ],
      },
      {
        key: "selectionMode",
        label: "Wechsel-Rhythmus",
        type: "select",
        group: "collection",
        width: "full",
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
        defaultValue: "museum-plaque",
        options: [
          { value: "museum-plaque", label: "Museums-Ausstellung (Gemälde + Plakette)" },
          { value: "gallery-full", label: "Maximales Kunstwerk (Dezente Signaturzeile)" },
          { value: "artwork-fullbleed", label: "Pures Kunstwerk (Randlos · Vollflächig)" },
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
        label: "QR-Code zum Original-Museumseintrag anzeigen",
        type: "boolean",
        group: "display",
        width: "half",
        visibleWhen: [{ field: "layoutStyle", in: ["museum-plaque", "catalog-card"] }],
        defaultValue: true,
      },
      {
        key: "artistQuery",
        label: "Künstler-Filter (optional)",
        type: "text",
        group: "filters",
        width: "half",
        defaultValue: "",
        placeholder: "z. B. Monet, Van Gogh, Vermeer, Rembrandt, Hokusai",
        description:
          "Mehrere Künstlernamen mit Komma trennen. Leer lassen für volle Vielfalt innerhalb von Stil & Epoche.",
      },
      {
        key: "searchQuery",
        label: "Motiv / Stichwort (optional)",
        type: "text",
        group: "filters",
        width: "half",
        defaultValue: "",
        placeholder: "z. B. water lilies, venice, bridge, flowers, night",
        description:
          "Englische Begriffe liefern bei allen drei internationalen Museen die präzisesten Treffer.",
      },
      {
        key: "orientationFilter",
        label: "Ausrichtungsfilter (Hoch-/Querformat)",
        type: "select",
        group: "filters",
        width: "full",
        defaultValue: "prefer-matching",
        options: [
          { value: "prefer-matching", label: "Passend zum Rahmen bevorzugen (Hoch-/Querformat)" },
          { value: "only-matching", label: "Nur passende Ausrichtung zulassen" },
          { value: "all", label: "Alle Formate zeigen" },
        ],
      },
      {
        key: "highlightsOnly",
        label: "Museums-Highlights & Meisterwerke bevorzugen",
        type: "boolean",
        group: "filters",
        width: "full",
        defaultValue: true,
        description: "Lockert sich automatisch, falls eine sehr enge Filter-Kombi keinen Treffer hat.",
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

    const result = await fetchArtworkForConfig(ctx.config, {
      pluginCacheDir: ctx.pluginCacheDir,
      orientation: ctx.orientation,
      timezone: ctx.timezone,
      recentIds,
    });

    if (!result.artwork) {
      return {
        kind: "html",
        html: renderArtworkErrorHtml(ctx.logicalWidth, ctx.logicalHeight, lang, result.errorReason),
        meta: {
          error: true,
          errorReason: result.errorReason ?? "no-artwork",
        },
      };
    }

    const artwork = result.artwork;
    const isSmall = Math.min(ctx.logicalWidth, ctx.logicalHeight) <= 500;
    const isFullbleed = ctx.config.layoutStyle === "artwork-fullbleed";
    const maxW = isFullbleed
      ? Math.round(ctx.logicalWidth * 1.25)
      : Math.max(ctx.logicalWidth, ctx.logicalHeight, 1200);
    const maxH = isFullbleed
      ? Math.round(ctx.logicalHeight * 1.25)
      : Math.max(ctx.logicalWidth, ctx.logicalHeight, 1200);

    const [imageUri, qrSvg] = await Promise.all([
      fetchImageAsDataUri(artwork.imageUrl, {
        maxWidth: maxW,
        maxHeight: maxH,
        cacheRoot: ctx.pluginCacheDir,
        cacheKey: isFullbleed
          ? `art-img-fb-${artwork.id}-${ctx.logicalWidth}x${ctx.logicalHeight}`
          : `art-img-${artwork.id}`,
        timeoutMs: 15_000,
      }),
      ctx.config.showQrCode &&
      ctx.config.layoutStyle !== "gallery-full" &&
      ctx.config.layoutStyle !== "artwork-fullbleed"
        ? generateQrSvg(artwork.museumUrl).catch(() => "")
        : Promise.resolve(""),
    ]);

    if (!imageUri) {
      return {
        kind: "html",
        html: renderArtworkErrorHtml(
          ctx.logicalWidth,
          ctx.logicalHeight,
          lang,
          `${artwork.museumShort}: image download unavailable`
        ),
        meta: {
          error: true,
          artworkId: artwork.id,
          source: artwork.source,
          errorReason: "image-fetch-failed",
        },
      };
    }

    if (ctx.config.selectionMode === "rotate") {
      ctx.updateState({
        recentArtworkIds: result.nextRecentIds,
        lastArtworkId: artwork.id,
      });
    } else if (ctx.state.lastArtworkId !== artwork.id) {
      ctx.updateState({ lastArtworkId: artwork.id });
    }

    let html: string;
    if (ctx.config.layoutStyle === "artwork-fullbleed") {
      html = renderArtworkFullbleedHtml({
        width: ctx.logicalWidth,
        height: ctx.logicalHeight,
        lang,
        artwork,
        imageUri,
      });
    } else if (ctx.config.layoutStyle === "gallery-full") {
      const imageDims = await measureDataUri(imageUri);
      html = renderGalleryFullHtml({
        width: ctx.logicalWidth,
        height: ctx.logicalHeight,
        lang,
        artwork,
        imageUri,
        imageDims,
        frameFit: ctx.config.frameFit,
      });
    } else if (ctx.config.layoutStyle === "catalog-card") {
      const imageDims = await measureDataUri(imageUri);
      html = renderCatalogCardHtml({
        width: ctx.logicalWidth,
        height: ctx.logicalHeight,
        lang,
        artwork,
        imageUri,
        imageDims,
        qrSvg: isSmall && ctx.logicalWidth < 600 ? "" : qrSvg,
        stylePreset: ctx.config.stylePreset,
        frameFit: ctx.config.frameFit,
        showDescription: ctx.config.showDescription,
        relaxedNote: result.relaxedNote,
      });
    } else {
      const imageDims = await measureDataUri(imageUri);
      html = renderMuseumPlaqueHtml({
        width: ctx.logicalWidth,
        height: ctx.logicalHeight,
        lang,
        artwork,
        imageUri,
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
        artworkId: artwork.id,
        source: artwork.source,
        museumName: artwork.museumName,
        title: artwork.title,
        artist: artwork.artist,
        dateDisplay: artwork.dateDisplay,
        aspectRatio: artwork.aspectRatio,
        layoutStyle: ctx.config.layoutStyle,
        candidateCount: result.candidateCount,
        relaxedNote: result.relaxedNote,
      },
    };
  },
};
