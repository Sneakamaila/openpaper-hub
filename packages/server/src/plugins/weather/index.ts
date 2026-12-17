import { z } from "zod";
import type { OpenPaperPlugin } from "../types.js";
import { escapeHtml } from "../utils/htmlHelpers.js";
import {
  describeWmoCode,
  fetchWeatherBundle,
  renderSpectraWeatherIcon,
  type WeatherHourlyPoint,
} from "./openMeteo.js";

export const WeatherConfigSchema = z.object({
  location: z.string().min(1).max(80).default("Berlin"),
  latitude: z.number().min(-90).max(90).default(0),
  longitude: z.number().min(-180).max(180).default(0),
  forecastDays: z.number().int().min(3).max(7).default(5),
  showHourlyChart: z.boolean().default(true),
  showDetails: z.boolean().default(true),
});

export type WeatherConfig = z.infer<typeof WeatherConfigSchema>;

function buildHourlyChartSvg(
  hourly: WeatherHourlyPoint[],
  width: number,
  height: number
): string {
  if (hourly.length < 2) return "";
  const padL = 46;
  const padR = 24;
  const padT = 34;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const temps = hourly.map((h) => h.temp);
  const rawMin = Math.min(...temps);
  const rawMax = Math.max(...temps);
  const minT = Math.floor(rawMin - 1.5);
  const maxT = Math.ceil(rawMax + 1.5);
  const spanT = Math.max(2, maxT - minT);

  const mapX = (i: number) => padL + (i / (hourly.length - 1)) * plotW;
  const mapTempY = (t: number) => padT + (1 - (t - minT) / spanT) * plotH;

  const barW = Math.max(8, Math.floor(plotW / hourly.length) - 6);
  const bars = hourly
    .map((h, i) => {
      if (h.precipProb <= 2) return "";
      const x = mapX(i) - barW / 2;
      const barH = Math.round((Math.min(100, h.precipProb) / 100) * (plotH * 0.55));
      const y = padT + plotH - barH;
      return `<rect x="${x.toFixed(1)}" y="${y}" width="${barW}" height="${barH}" fill="#0000FF"/>`;
    })
    .join("");

  const points = hourly
    .map((h, i) => `${mapX(i).toFixed(1)},${mapTempY(h.temp).toFixed(1)}`)
    .join(" ");

  const labels = hourly
    .map((h, i) => {
      const x = mapX(i);
      const y = mapTempY(h.temp);
      const showTemp = i % 3 === 0 || i === hourly.length - 1;
      const showHour = i % 3 === 0 || i === hourly.length - 1;
      return `
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="#FF0000" stroke="#000000" stroke-width="2"/>
        ${
          showTemp
            ? `<text x="${x.toFixed(1)}" y="${(y - 12).toFixed(
                1
              )}" text-anchor="middle" font-size="16" font-weight="800" fill="#000000">${Math.round(
                h.temp
              )}°</text>`
            : ""
        }
        ${
          showHour
            ? `<text x="${x.toFixed(1)}" y="${
                height - 8
              }" text-anchor="middle" font-size="15" font-weight="700" fill="#000000">${h.hourLabel}</text>`
            : ""
        }
      `;
    })
    .join("");

  // Baseline grid
  const midT = Math.round((minT + maxT) / 2);
  const midY = mapTempY(midT);

  return `<svg width="100%" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
    <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${
      padT + plotH
    }" stroke="#000000" stroke-width="2"/>
    <line x1="${padL}" y1="${midY.toFixed(1)}" x2="${width - padR}" y2="${midY.toFixed(
      1
    )}" stroke="#000000" stroke-width="1" stroke-dasharray="6 6"/>
    <text x="${padL - 8}" y="${midY.toFixed(1)}" text-anchor="end" dominant-baseline="middle" font-size="14" font-weight="700" fill="#000000">${midT}°</text>
    <text x="${padL - 8}" y="${padT + plotH}" text-anchor="end" dominant-baseline="middle" font-size="14" font-weight="700" fill="#000000">${minT}°</text>
    ${bars}
    <polyline fill="none" stroke="#000000" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round" points="${points}"/>
    ${labels}
  </svg>`;
}

export const weatherPlugin: OpenPaperPlugin<WeatherConfig> = {
  manifest: {
    id: "weather",
    name: "Wetter (DWD / Open-Meteo)",
    description:
      "Präzise Lokalvorhersage ohne API-Key mit 18-Stunden-Temperaturkurve, Regenwahrscheinlichkeit und Mehrtages-Ausblick.",
    category: "info",
    icon: "CloudSun",
    recommendedPreset: "editorial-hybrid",
    supportsSync: false,
    groups: [
      { id: "location", label: "Standort & Zeitraum" },
      { id: "display", label: "Darstellung" },
      {
        id: "coordinates",
        label: "Manuelle Koordinaten",
        description: "Nur nötig, falls dein Ortsname nicht eindeutig erkannt wird (0 = automatisch).",
        collapsible: true,
        activeKeys: ["latitude", "longitude"],
      },
    ],
    fields: [
      {
        key: "location",
        label: "Ort / Stadt",
        type: "text",
        group: "location",
        width: "half",
        placeholder: "z. B. Berlin, München, Hamburg",
        defaultValue: "Berlin",
      },
      {
        key: "forecastDays",
        label: "Vorhersage-Tage",
        type: "number",
        group: "location",
        width: "half",
        min: 3,
        max: 7,
        defaultValue: 5,
      },
      {
        key: "showHourlyChart",
        label: "18-Stunden Temperatur- & Regenverlauf anzeigen",
        type: "boolean",
        group: "display",
        width: "half",
        defaultValue: true,
      },
      {
        key: "showDetails",
        label: "Gefühlte Temperatur, Wind, Luftfeuchte & Sonnenzeiten",
        type: "boolean",
        group: "display",
        width: "half",
        defaultValue: true,
      },
      {
        key: "latitude",
        label: "Breitengrad (optional, 0 = automatisch)",
        type: "number",
        group: "coordinates",
        width: "half",
        min: -90,
        max: 90,
        step: 0.01,
        defaultValue: 0,
      },
      {
        key: "longitude",
        label: "Längengrad (optional, 0 = automatisch)",
        type: "number",
        group: "coordinates",
        width: "half",
        min: -180,
        max: 180,
        step: 0.01,
        defaultValue: 0,
      },
    ],
  },
  configSchema: WeatherConfigSchema,
  defaultConfig: WeatherConfigSchema.parse({}),

  async render(ctx) {
    const lang = ctx.language;
    const isEn = lang === "en";
    const locale = isEn ? "en-US" : "de-DE";

    const wx = await fetchWeatherBundle({
      location: ctx.config.location,
      latitude: ctx.config.latitude,
      longitude: ctx.config.longitude,
      forecastDays: ctx.config.forecastDays,
      timezone: ctx.timezone,
      cacheRoot: ctx.pluginCacheDir,
      lang,
    });

    const isLandscape = ctx.logicalWidth > ctx.logicalHeight;
    const isSmall = Math.min(ctx.logicalWidth, ctx.logicalHeight) <= 500;
    const pad = isSmall ? 24 : 52;
    const cond = describeWmoCode(wx.current.code, lang);
    const today = wx.daily[0];

    const nowDateStr = new Intl.DateTimeFormat(locale, {
      timeZone: ctx.timezone,
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(new Date());
    const nowTimeStr = new Intl.DateTimeFormat(locale, {
      timeZone: ctx.timezone,
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());

    const allMins = wx.daily.map((d) => d.tempMin);
    const allMaxs = wx.daily.map((d) => d.tempMax);
    const globalMin = Math.min(...allMins);
    const globalMax = Math.max(...allMaxs);
    const globalSpan = Math.max(1, globalMax - globalMin);

    const chartSvg =
      ctx.config.showHourlyChart && !isSmall
        ? buildHourlyChartSvg(
            wx.hourly,
            isLandscape ? 820 : 1080,
            isLandscape ? 300 : 280
          )
        : "";

    const dailyItems = wx.daily.slice(0, isSmall ? 3 : ctx.config.forecastDays);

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
    gap: ${isSmall ? 12 : 24}px;
  }
  .masthead {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    border-bottom: ${isSmall ? 3 : 5}px solid #000000;
    padding-bottom: ${isSmall ? 10 : 18}px;
  }
  .kicker {
    display: inline-block;
    background: #000000;
    color: #FFFFFF;
    font-size: ${isSmall ? 11 : 17}px;
    font-weight: 800;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    padding: ${isSmall ? "3px 8px" : "6px 14px"};
    margin-bottom: ${isSmall ? 6 : 10}px;
  }
  .city {
    font-size: ${isSmall ? 32 : 56}px;
    font-weight: 900;
    line-height: 1;
    letter-spacing: -0.02em;
  }
  .city-sub {
    margin-top: 4px;
    font-size: ${isSmall ? 13 : 20}px;
    font-weight: 600;
  }
  .date-box {
    text-align: right;
    font-size: ${isSmall ? 13 : 22}px;
    font-weight: 800;
  }
  .date-box span {
    display: block;
    font-size: ${isSmall ? 11 : 17}px;
    font-weight: 600;
    margin-top: 4px;
  }
  .top-section {
    display: grid;
    grid-template-columns: ${isLandscape && !isSmall ? "0.95fr 1.25fr" : "1fr"};
    gap: ${isSmall ? 12 : 28}px;
    align-items: stretch;
  }
  .hero-box {
    border: ${isSmall ? 2 : 4}px solid #000000;
    padding: ${isSmall ? 14 : 28}px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: ${isSmall ? 10 : 20}px;
  }
  .hero-main {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
  .temp-now {
    font-size: ${isSmall ? 68 : isLandscape ? 122 : 148}px;
    font-weight: 900;
    line-height: 0.92;
    letter-spacing: -0.04em;
  }
  .cond-title {
    font-size: ${isSmall ? 18 : 30}px;
    font-weight: 800;
    margin-top: 8px;
  }
  .minmax {
    font-size: ${isSmall ? 14 : 22}px;
    font-weight: 700;
    margin-top: 4px;
  }
  .minmax .hi { color: #FF0000; }
  .minmax .lo { color: #0000FF; }
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(${isSmall ? 2 : 4}, 1fr);
    gap: ${isSmall ? 8 : 14}px;
    border-top: 3px solid #000000;
    padding-top: ${isSmall ? 10 : 18}px;
  }
  .stat-k {
    font-size: ${isSmall ? 10 : 15}px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .stat-v {
    font-size: ${isSmall ? 16 : 25}px;
    font-weight: 900;
    margin-top: 3px;
  }
  .chart-card {
    border: 4px solid #000000;
    padding: 22px 24px 16px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .section-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
  }
  .section-title {
    font-size: ${isSmall ? 12 : 19}px;
    font-weight: 900;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }
  .legend {
    display: flex;
    gap: 16px;
    font-size: 16px;
    font-weight: 700;
  }
  .dot-red { display: inline-block; width: 12px; height: 12px; background: #FF0000; border: 2px solid #000000; margin-right: 6px; }
  .dot-blue { display: inline-block; width: 12px; height: 12px; background: #0000FF; margin-right: 6px; }
  .daily-grid {
    display: grid;
    grid-template-columns: repeat(${dailyItems.length}, 1fr);
    gap: ${isSmall ? 8 : 16}px;
  }
  .day-card {
    border: ${isSmall ? 2 : 3}px solid #000000;
    padding: ${isSmall ? "8px 10px" : "18px 16px"};
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: ${isSmall ? 4 : 10}px;
  }
  .day-card.today {
    border-width: ${isSmall ? 3 : 5}px;
  }
  .day-name {
    font-size: ${isSmall ? 14 : 23}px;
    font-weight: 900;
  }
  .day-date {
    font-size: ${isSmall ? 11 : 16}px;
    font-weight: 700;
  }
  .rain-badge {
    background: #0000FF;
    color: #FFFFFF;
    font-size: ${isSmall ? 11 : 16}px;
    font-weight: 800;
    padding: 2px 10px;
  }
  .rain-none {
    font-size: ${isSmall ? 11 : 16}px;
    font-weight: 700;
  }
  .range-bar-wrap {
    width: 100%;
    height: ${isSmall ? 8 : 12}px;
    border: 2px solid #000000;
    background: #FFFFFF;
    position: relative;
  }
  .range-bar-fill {
    position: absolute;
    top: 0;
    bottom: 0;
    background: #FF0000;
  }
  .day-temps {
    display: flex;
    justify-content: space-between;
    width: 100%;
    font-size: ${isSmall ? 14 : 22}px;
    font-weight: 900;
  }
  .day-temps .lo { color: #0000FF; }
  .day-temps .hi { color: #FF0000; }
  .footer {
    border-top: 3px solid #000000;
    padding-top: ${isSmall ? 6 : 12}px;
    display: flex;
    justify-content: space-between;
    font-size: ${isSmall ? 11 : 16}px;
    font-weight: 700;
  }
</style>
</head>
<body>
  <div class="page">
    <header class="masthead">
      <div>
        <div class="kicker">${isEn ? "Weather Forecast · Open-Meteo" : "Wetterbericht · Open-Meteo / DWD"}</div>
        <div class="city">${escapeHtml(wx.locationName)}</div>
        ${
          wx.locationSub
            ? `<div class="city-sub">${escapeHtml(wx.locationSub)}</div>`
            : ""
        }
      </div>
      <div class="date-box">
        ${escapeHtml(nowDateStr)}
        <span>${isEn ? `Updated ${escapeHtml(nowTimeStr)}` : `Stand: ${escapeHtml(nowTimeStr)} Uhr`}</span>
      </div>
    </header>

    <div class="top-section">
      <section class="hero-box">
        <div class="hero-main">
          <div>
            <div class="temp-now">${Math.round(wx.current.temp)}°</div>
            <div class="cond-title">${escapeHtml(cond.label)}</div>
            ${
              today
                ? `<div class="minmax">${isEn ? "Today:" : "Heute:"} <span class="lo">${Math.round(
                    today.tempMin
                  )}°</span> / <span class="hi">${Math.round(today.tempMax)}°</span></div>`
                : ""
            }
          </div>
          <div>${renderSpectraWeatherIcon(wx.current.code, isSmall ? 84 : 152, wx.current.isDay)}</div>
        </div>

        ${
          ctx.config.showDetails
            ? `<div class="stats-grid">
                <div>
                  <div class="stat-k">${isEn ? "Feels Like" : "Gefühlt"}</div>
                  <div class="stat-v">${Math.round(wx.current.apparentTemp)}°C</div>
                </div>
                <div>
                  <div class="stat-k">${isEn ? "Wind" : "Wind"}</div>
                  <div class="stat-v">${Math.round(wx.current.windSpeed)} km/h</div>
                </div>
                <div>
                  <div class="stat-k">${isEn ? "Humidity" : "Feuchte"}</div>
                  <div class="stat-v">${Math.round(wx.current.humidity)}%</div>
                </div>
                <div>
                  <div class="stat-k">${isEn ? "Sun" : "Sonne"}</div>
                  <div class="stat-v">${today ? `${today.sunrise}–${today.sunset}` : "—"}</div>
                </div>
              </div>`
            : ""
        }
      </section>

      ${
        chartSvg
          ? `<section class="chart-card">
              <div class="section-head">
                <span class="section-title">${isEn ? "18-Hour Outlook" : "18-Stunden-Verlauf"}</span>
                <span class="legend">
                  <span><i class="dot-red"></i>${isEn ? "Temperature" : "Temperatur"}</span>
                  <span><i class="dot-blue"></i>${isEn ? "Rain %" : "Regen %"}</span>
                </span>
              </div>
              <div>${chartSvg}</div>
            </section>`
          : ""
      }
    </div>

    <section>
      <div class="section-head">
        <span class="section-title">${
          isEn ? `${dailyItems.length}-Day Forecast` : `${dailyItems.length}-Tage-Aussicht`
        }</span>
      </div>
      <div class="daily-grid">
        ${dailyItems
          .map((d, idx) => {
            const leftPct = Math.round(((d.tempMin - globalMin) / globalSpan) * 100);
            const widthPct = Math.max(
              14,
              Math.round(((d.tempMax - d.tempMin) / globalSpan) * 100)
            );
            const rainWord = isEn ? "Rain" : "Regen";
            return `<div class="day-card ${idx === 0 ? "today" : ""}">
              <div>
                <div class="day-name">${escapeHtml(d.weekdayShort)}</div>
                <div class="day-date">${escapeHtml(d.dateShort)}</div>
              </div>
              ${renderSpectraWeatherIcon(d.code, isSmall ? 46 : 78, true)}
              ${
                d.precipProbMax >= 15
                  ? `<div class="rain-badge">${Math.round(d.precipProbMax)}% ${rainWord}</div>`
                  : `<div class="rain-none">${Math.round(d.precipProbMax)}% ${rainWord}</div>`
              }
              <div class="range-bar-wrap">
                <div class="range-bar-fill" style="left:${Math.min(
                  85,
                  leftPct
                )}%;width:${Math.min(100 - leftPct, widthPct)}%;"></div>
              </div>
              <div class="day-temps">
                <span class="lo">${Math.round(d.tempMin)}°</span>
                <span class="hi">${Math.round(d.tempMax)}°</span>
              </div>
            </div>`;
          })
          .join("")}
      </div>
    </section>

    <footer class="footer">
      <span>OpenPaper Hub · ${escapeHtml(wx.locationName)}</span>
      <span>${isEn ? "Data: Open-Meteo" : "Daten: Open-Meteo / DWD ICON"}</span>
    </footer>
  </div>
</body>
</html>`;

    return {
      kind: "html",
      html,
      meta: {
        location: wx.locationName,
        tempC: wx.current.temp,
        condition: cond.label,
      },
    };
  },
};
