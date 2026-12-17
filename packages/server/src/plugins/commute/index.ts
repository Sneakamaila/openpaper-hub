import { z } from "zod";
import type { OpenPaperPlugin } from "../types.js";
import { escapeHtml, truncateText } from "../utils/htmlHelpers.js";
import { describeWmoCode, fetchWeatherBundle, renderSpectraWeatherIcon } from "../weather/openMeteo.js";
import {
  fetchGoogleCommute,
  fetchOsmCommute,
  type CommuteResult,
  type CommuteTravelMode,
  type TrafficSeverity,
} from "./routeEngine.js";

export const CommuteConfigSchema = z.object({
  title: z.string().min(1).max(60).default("Arbeitsweg"),
  origin: z.string().default(""),
  destination: z.string().default(""),
  originLabel: z.string().default("Zuhause"),
  destinationLabel: z.string().default("Arbeit"),
  travelMode: z.enum(["DRIVE", "BICYCLE", "TRANSIT", "WALK"]).default("DRIVE"),
  googleMapsApiKey: z.string().default(""),
  showAlternatives: z.boolean().default(true),
  showWeatherStrip: z.boolean().default(true),
});

export type CommuteConfig = z.infer<typeof CommuteConfigSchema>;

function formatMinutes(sec: number, isEn: boolean): string {
  const totalMin = Math.max(1, Math.round(sec / 60));
  if (totalMin < 60) return `${totalMin} ${isEn ? "min" : "Min."}`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h} ${isEn ? "h" : "Std."} ${String(m).padStart(2, "0")} ${isEn ? "m" : "Min."}`;
}

function formatDistanceKm(meters: number, isEn: boolean): string {
  if (meters < 1000) return `${meters} m`;
  const km = (meters / 1000).toFixed(1);
  return `${isEn ? km : km.replace(".", ",")} km`;
}

function formatEtaClock(durationSec: number, timeZone: string, isEn: boolean): string {
  const eta = new Date(Date.now() + durationSec * 1000);
  const clock = new Intl.DateTimeFormat(isEn ? "en-US" : "de-DE", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(eta);
  return isEn ? `ETA ${clock}` : `Ankunft ca. ${clock} Uhr`;
}

function getTravelModeLabel(mode: CommuteTravelMode, isEn: boolean): string {
  switch (mode) {
    case "BICYCLE":
      return isEn ? "Bike" : "Fahrrad";
    case "WALK":
      return isEn ? "Walk" : "Zu Fuß";
    case "TRANSIT":
      return isEn ? "Transit" : "ÖPNV";
    default:
      return isEn ? "Car" : "Auto";
  }
}

function getSeverityStyle(
  severity: TrafficSeverity,
  delaySec: number,
  isEn: boolean,
  provider: "google" | "osm"
): { bg: string; fg: string; statusText: string } {
  const delayMin = Math.round(delaySec / 60);
  if (severity === "heavy") {
    return {
      bg: "#FF0000",
      fg: "#FFFFFF",
      statusText:
        delayMin >= 1
          ? isEn
            ? `+${delayMin} min Heavy Traffic`
            : `+${delayMin} Min. Stau / Verzögerung`
          : isEn
            ? "Heavy Traffic"
            : "Starke Verzögerung",
    };
  }
  if (severity === "moderate") {
    return {
      bg: "#FFFF00",
      fg: "#000000",
      statusText:
        delayMin >= 1
          ? isEn
            ? `+${delayMin} min Moderate Delay`
            : `+${delayMin} Min. zähfließend`
          : isEn
            ? "Moderate Traffic"
            : "Mäßiger Verkehr",
    };
  }
  if (severity === "free") {
    return {
      bg: "#00FF00",
      fg: "#FFFFFF",
      statusText: isEn ? "Traffic Flowing · Clear" : "Freie Fahrt",
    };
  }
  return {
    bg: "#0000FF",
    fg: "#FFFFFF",
    statusText:
      provider === "osm"
        ? isEn
          ? "Standard Route (No Live Traffic)"
          : "Standard-Route (ohne Live-Stau)"
        : isEn
          ? "Route Ready"
          : "Route berechnet",
  };
}

function renderCommuteNoticeCard(opts: {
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
  const pad = isSmall ? 20 : 54;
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
  .wrap { width: 100%; height: 100%; padding: ${pad}px; }
  .card {
    width: 100%;
    height: 100%;
    border: ${isSmall ? 3 : 5}px solid #000000;
    padding: ${isSmall ? 18 : 44}px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .top-bar {
    background: ${opts.isError ? "#FF0000" : "#0000FF"};
    color: #FFFFFF;
    padding: ${isSmall ? "8px 12px" : "14px 22px"};
    display: flex;
    justify-content: space-between;
    font-size: ${isSmall ? 12 : 18}px;
    font-weight: 900;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }
  h1 {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 26 : 50}px;
    line-height: 1.08;
    font-weight: 900;
  }
  p { font-size: ${isSmall ? 14 : 23}px; line-height: 1.45; margin-top: 14px; }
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
        <span>${opts.lang === "en" ? "MORNING COMMUTE" : "MORGEN-ROUTE"}</span>
      </div>
      <div>
        <h1>${escapeHtml(opts.headline)}</h1>
        <p>${escapeHtml(opts.body)}</p>
      </div>
      <div class="hint">${escapeHtml(opts.hint)}</div>
    </div>
  </div>
</body>
</html>`;
}

function buildCommuteHtml(params: {
  width: number;
  height: number;
  lang: "de" | "en";
  timeZone: string;
  title: string;
  originLabel: string;
  destinationLabel: string;
  travelMode: CommuteTravelMode;
  commute: CommuteResult;
  showAlternatives: boolean;
  weatherInfo?: { temp: number; label: string; precipProb: number; iconSvg: string } | null;
}): string {
  const { width, height, lang, timeZone, commute } = params;
  const isEn = lang === "en";
  const isLandscape = width > height;
  const isSmall = Math.min(width, height) <= 500;
  const pad = isSmall ? 18 : 42;

  const effectiveTitle =
    isEn && params.title === "Arbeitsweg" ? "Morning Commute" : params.title;
  const originLbl =
    isEn && params.originLabel === "Zuhause" ? "Home" : params.originLabel;
  const destLbl =
    isEn && params.destinationLabel === "Arbeit" ? "Work" : params.destinationLabel;

  const nowClock = new Intl.DateTimeFormat(isEn ? "en-US" : "de-DE", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());

  const sev = getSeverityStyle(
    commute.severity,
    commute.primary.delaySeconds,
    isEn,
    commute.provider
  );
  const etaLabel = formatEtaClock(commute.primary.durationSeconds, timeZone, isEn);
  const durationLabel = formatMinutes(commute.primary.durationSeconds, isEn);
  const distLabel = formatDistanceKm(commute.primary.distanceMeters, isEn);
  const modeLabel = getTravelModeLabel(params.travelMode, isEn);

  const altCards = params.showAlternatives
    ? commute.alternatives.slice(0, isSmall ? 1 : 2)
    : [];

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
    gap: ${isSmall ? 10 : 18}px;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    border-bottom: ${isSmall ? 3 : 4}px solid #000000;
    padding-bottom: ${isSmall ? 6 : 12}px;
    gap: 14px;
    flex-shrink: 0;
  }
  .kicker {
    font-size: ${isSmall ? 10 : 15}px;
    font-weight: 900;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #0000FF;
    margin-bottom: 2px;
  }
  h1 {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 24 : isLandscape ? 42 : 44}px;
    font-weight: 900;
    line-height: 1;
  }
  .route-sub {
    margin-top: 4px;
    font-size: ${isSmall ? 12 : 19}px;
    font-weight: 700;
  }
  .time-chip {
    border: 2px solid #000000;
    padding: ${isSmall ? "3px 8px" : "6px 14px"};
    font-size: ${isSmall ? 11 : 17}px;
    font-weight: 800;
    white-space: nowrap;
  }
  .hero-banner {
    background: ${sev.bg};
    color: ${sev.fg};
    border: ${isSmall ? 3 : 4}px solid #000000;
    padding: ${isSmall ? "10px 14px" : "18px 26px"};
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-shrink: 0;
  }
  .hero-duration {
    font-size: ${isSmall ? 34 : 68}px;
    font-weight: 900;
    line-height: 1;
    letter-spacing: -0.02em;
  }
  .hero-right {
    text-align: right;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .hero-status {
    font-size: ${isSmall ? 13 : 23}px;
    font-weight: 900;
  }
  .hero-eta {
    font-size: ${isSmall ? 12 : 20}px;
    font-weight: 800;
  }
  .main-grid {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: ${
      isSmall ? (isLandscape ? "1.3fr 0.7fr" : "1fr") : isLandscape ? "1.35fr 0.65fr" : "1fr"
    };
    grid-template-rows: ${!isLandscape ? "1fr auto" : "1fr"};
    gap: ${isSmall ? 10 : 18}px;
  }
  .map-box {
    border: ${isSmall ? 3 : 4}px solid #000000;
    background: #FFFFFF;
    position: relative;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .map-box img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .map-fallback {
    padding: 24px;
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 10px;
    align-items: center;
    justify-content: center;
  }
  .map-fallback strong { font-size: ${isSmall ? 14 : 22}px; }
  .map-fallback span { font-size: ${isSmall ? 11 : 17}px; }
  .side-col {
    display: flex;
    flex-direction: column;
    gap: ${isSmall ? 8 : 14}px;
    justify-content: space-between;
  }
  .route-cards {
    display: grid;
    grid-template-columns: ${
      isLandscape ? "1fr" : `repeat(${1 + altCards.length}, 1fr)`
    };
    gap: ${isSmall ? 8 : 12}px;
  }
  .route-card {
    border: 3px solid #000000;
    padding: ${isSmall ? "8px 10px" : "14px 18px"};
    background: #FFFFFF;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .route-card.primary { border-width: 4px; }
  .rc-tag {
    font-size: ${isSmall ? 10 : 14}px;
    font-weight: 900;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: #0000FF;
  }
  .rc-name {
    font-size: ${isSmall ? 13 : 20}px;
    font-weight: 900;
    line-height: 1.2;
  }
  .rc-meta {
    font-size: ${isSmall ? 12 : 18}px;
    font-weight: 700;
  }
  .weather-strip {
    border: 3px solid #000000;
    padding: ${isSmall ? "6px 10px" : "10px 18px"};
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    background: #FFFFFF;
  }
  .ws-left {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: ${isSmall ? 13 : 20}px;
    font-weight: 800;
  }
  .ws-rain {
    background: #0000FF;
    color: #FFFFFF;
    padding: 3px 10px;
    font-size: ${isSmall ? 11 : 17}px;
    font-weight: 800;
  }
  .footer {
    border-top: 2px solid #000000;
    padding-top: ${isSmall ? 5 : 9}px;
    display: flex;
    justify-content: space-between;
    font-size: ${isSmall ? 10 : 15}px;
    font-weight: 700;
    flex-shrink: 0;
  }
</style>
</head>
<body>
  <div class="page">
    <div class="header">
      <div>
        <div class="kicker">${escapeHtml(modeLabel)} · ${escapeHtml(
          commute.provider === "google" ? "GOOGLE MAPS LIVE" : "OPENSTREETMAP"
        )}</div>
        <h1>${escapeHtml(effectiveTitle)}</h1>
        <div class="route-sub">${escapeHtml(originLbl)} → ${escapeHtml(destLbl)}</div>
      </div>
      <div class="time-chip">${isEn ? "Updated" : "Stand"} ${escapeHtml(nowClock)}</div>
    </div>

    <div class="hero-banner">
      <div class="hero-duration">${escapeHtml(durationLabel)}</div>
      <div class="hero-right">
        <div class="hero-status">${escapeHtml(sev.statusText)}</div>
        <div class="hero-eta">${escapeHtml(etaLabel)} · ${escapeHtml(distLabel)}</div>
      </div>
    </div>

    <div class="main-grid">
      <div class="map-box">
        ${
          commute.mapImageDataUri
            ? `<img src="${commute.mapImageDataUri}" alt="Route map"/>`
            : `<div class="map-fallback">
                <strong>${escapeHtml(originLbl)} → ${escapeHtml(destLbl)} (${escapeHtml(distLabel)})</strong>
                <span>${escapeHtml(
                  commute.warning ||
                    (isEn ? "Map preview currently unavailable." : "Kartenvorschau momentan nicht verfügbar.")
                )}</span>
              </div>`
        }
      </div>

      <div class="side-col">
        <div class="route-cards">
          <div class="route-card primary">
            <div class="rc-tag">${isEn ? "MAIN ROUTE" : "HAUPTROUTE"}</div>
            <div class="rc-name">${escapeHtml(truncateText(commute.primary.summary, 42))}</div>
            <div class="rc-meta">${escapeHtml(durationLabel)} · ${escapeHtml(distLabel)}</div>
          </div>
          ${altCards
            .map(
              (alt, i) => `
            <div class="route-card">
              <div class="rc-tag">${isEn ? `ALT ${i + 1}` : `ALTERNATIVE ${i + 1}`}</div>
              <div class="rc-name">${escapeHtml(truncateText(alt.summary, 42))}</div>
              <div class="rc-meta">${escapeHtml(
                formatMinutes(alt.durationSeconds, isEn)
              )} · ${escapeHtml(formatDistanceKm(alt.distanceMeters, isEn))}</div>
            </div>`
            )
            .join("")}
        </div>

        ${
          params.weatherInfo && !isSmall
            ? `<div class="weather-strip">
                <div class="ws-left">
                  ${params.weatherInfo.iconSvg}
                  <span>${escapeHtml(destLbl)}: ${Math.round(params.weatherInfo.temp)}°C · ${escapeHtml(
                    params.weatherInfo.label
                  )}</span>
                </div>
                <span class="ws-rain">${params.weatherInfo.precipProb}% ${
                  isEn ? "Rain" : "Regen"
                }</span>
              </div>`
            : ""
        }
      </div>
    </div>

    <div class="footer">
      <span>${escapeHtml(commute.mapAttribution)}</span>
      <span>OpenPaper Hub</span>
    </div>
  </div>
</body>
</html>`;
}

export const commutePlugin: OpenPaperPlugin<CommuteConfig> = {
  manifest: {
    id: "commute",
    name: "Arbeitsweg & Verkehr (Maps)",
    description:
      "Morgendliche Pendler-Übersicht mit Fahrzeit, Ankunft, Routenkarte & Zielwetter — mit Live-Verkehr (Google Maps API) oder kostenlos via OpenStreetMap.",
    category: "info",
    icon: "Navigation",
    recommendedPreset: "editorial-hybrid",
    supportsSync: false,
    groups: [
      { id: "route", label: "Strecke & Verkehrsmittel" },
      { id: "display", label: "Darstellung & Extras" },
      {
        id: "liveTraffic",
        label: "Live-Verkehr · Google Maps",
        description: "Ohne API-Key wird automatisch kostenloses OpenStreetMap-Routing genutzt.",
        collapsible: true,
        activeKeys: ["googleMapsApiKey"],
      },
    ],
    fields: [
      {
        key: "originLabel",
        label: "Kurzname Start",
        type: "text",
        group: "route",
        width: "half",
        defaultValue: "Zuhause",
      },
      {
        key: "origin",
        label: "Start-Adresse",
        type: "text",
        group: "route",
        width: "half",
        placeholder: "z. B. Musterstraße 10, 10115 Berlin",
        defaultValue: "",
      },
      {
        key: "destinationLabel",
        label: "Kurzname Ziel",
        type: "text",
        group: "route",
        width: "half",
        defaultValue: "Arbeit",
      },
      {
        key: "destination",
        label: "Ziel-Adresse",
        type: "text",
        group: "route",
        width: "half",
        placeholder: "z. B. Alexanderplatz 1, 10178 Berlin",
        defaultValue: "",
      },
      {
        key: "travelMode",
        label: "Verkehrsmittel",
        type: "select",
        group: "route",
        width: "full",
        defaultValue: "DRIVE",
        options: [
          { value: "DRIVE", label: "Auto (inkl. Live-Verkehr bei Google Maps)" },
          { value: "BICYCLE", label: "Fahrrad" },
          { value: "WALK", label: "Zu Fuß" },
          { value: "TRANSIT", label: "ÖPNV (nur Google Maps Key)" },
        ],
      },
      {
        key: "title",
        label: "Überschrift",
        type: "text",
        group: "display",
        width: "full",
        defaultValue: "Arbeitsweg",
      },
      {
        key: "showAlternatives",
        label: "Alternativ-Routen zum Vergleich anzeigen",
        type: "boolean",
        group: "display",
        width: "half",
        defaultValue: true,
      },
      {
        key: "showWeatherStrip",
        label: "Aktuelles Wetter am Zielort einblenden",
        type: "boolean",
        group: "display",
        width: "half",
        defaultValue: true,
      },
      {
        key: "googleMapsApiKey",
        label: "Google Maps API-Key (optional, verschlüsselt)",
        type: "secret",
        group: "liveTraffic",
        width: "full",
        placeholder: "Leer lassen für kostenloses OpenStreetMap",
        description:
          "Mit Key (Routes API + Maps Static API): echte Google Maps Live-Staudaten. Ohne Key: kostenlose OpenStreetMap-Route ohne Live-Verkehr.",
        defaultValue: "",
      },
    ],
  },
  configSchema: CommuteConfigSchema,
  defaultConfig: CommuteConfigSchema.parse({}),

  async render(ctx) {
    const lang = ctx.language;
    const isEn = lang === "en";
    const cfg = ctx.config;

    if (!cfg.origin.trim() || !cfg.destination.trim()) {
      return {
        kind: "html",
        html: renderCommuteNoticeCard({
          width: ctx.logicalWidth,
          height: ctx.logicalHeight,
          lang,
          badge: isEn ? "ROUTE SETUP" : "ROUTE EINRICHTEN",
          headline: isEn ? "Configure Your Morning Commute" : "Arbeitsweg einrichten",
          body: isEn
            ? "Enter your home origin and destination address in Screens & Studio to view travel times, arrival ETA, and route maps every morning."
            : "Trage unter „Anzeigen & Studio“ deine Start- und Ziel-Adresse ein, um Fahrzeit, Ankunft und Routenkarte darzustellen.",
          hint: isEn
            ? "Optional: Add a Google Maps API Key (Routes API + Maps Static API) for live traffic delays, or leave blank for free OpenStreetMap routing."
            : "Optional: Mit Google Maps API-Key (Routes API + Maps Static API) bekommst du Live-Staudaten — ohne Key läuft alles kostenlos über OpenStreetMap.",
        }),
        meta: { configured: false },
      };
    }

    const isLandscape = ctx.logicalWidth > ctx.logicalHeight;
    const isSmall = Math.min(ctx.logicalWidth, ctx.logicalHeight) <= 500;
    const mapWidth = isSmall ? (isLandscape ? 460 : 420) : isLandscape ? 980 : 1110;
    const mapHeight = isSmall ? (isLandscape ? 250 : 340) : isLandscape ? 700 : 720;

    try {
      const apiKey = cfg.googleMapsApiKey.trim();
      const commute = apiKey
        ? await fetchGoogleCommute({
            origin: cfg.origin,
            destination: cfg.destination,
            travelMode: cfg.travelMode,
            apiKey,
            lang,
            mapWidth,
            mapHeight,
            cacheRoot: ctx.pluginCacheDir,
          })
        : await fetchOsmCommute({
            origin: cfg.origin,
            destination: cfg.destination,
            travelMode: cfg.travelMode,
            lang,
            mapWidth,
            mapHeight,
            cacheRoot: ctx.pluginCacheDir,
          });

      let weatherInfo: {
        temp: number;
        label: string;
        precipProb: number;
        iconSvg: string;
      } | null = null;

      if (cfg.showWeatherStrip && !isSmall) {
        try {
          const wx = await fetchWeatherBundle({
            location: cfg.destination,
            latitude: commute.primary.endLatLng.lat,
            longitude: commute.primary.endLatLng.lng,
            forecastDays: 3,
            timezone: ctx.timezone,
            cacheRoot: ctx.pluginCacheDir,
            lang,
          });
          const desc = describeWmoCode(wx.current.code, lang);
          weatherInfo = {
            temp: wx.current.temp,
            label: desc.label,
            precipProb: wx.hourly[0]?.precipProb ?? 0,
            iconSvg: renderSpectraWeatherIcon(wx.current.code, 42, wx.current.isDay),
          };
        } catch {
          weatherInfo = null;
        }
      }

      return {
        kind: "html",
        html: buildCommuteHtml({
          width: ctx.logicalWidth,
          height: ctx.logicalHeight,
          lang,
          timeZone: ctx.timezone,
          title: cfg.title,
          originLabel: cfg.originLabel,
          destinationLabel: cfg.destinationLabel,
          travelMode: cfg.travelMode,
          commute,
          showAlternatives: cfg.showAlternatives,
          weatherInfo,
        }),
        meta: {
          provider: commute.provider,
          durationSeconds: commute.primary.durationSeconds,
          delaySeconds: commute.primary.delaySeconds,
          severity: commute.severity,
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        kind: "html",
        html: renderCommuteNoticeCard({
          width: ctx.logicalWidth,
          height: ctx.logicalHeight,
          lang,
          isError: true,
          badge: isEn ? "ROUTE ERROR" : "ROUTEN-FEHLER",
          headline: isEn ? "Could Not Calculate Route" : "Route konnte nicht berechnet werden",
          body: msg,
          hint: isEn
            ? "Verify addresses, network connectivity, or your Google Maps API permissions (Routes API + Maps Static API)."
            : "Prüfe Start-/Zieladresse oder deine Google Maps API-Berechtigungen (Routes API + Maps Static API).",
        }),
        meta: { error: msg },
      };
    }
  },
};
