import { z } from "zod";
import type { OpenPaperPlugin } from "../types.js";
import { escapeHtml } from "../utils/htmlHelpers.js";

export const TestcardConfigSchema = z.object({
  headline: z.string().max(80).default("OpenPaper Hub"),
  subtitle: z.string().max(120).default("Lokale OpenPaper E-Paper Zentrale"),
  showColorBars: z.boolean().default(true),
  showDeviceTelemetry: z.boolean().default(true),
});

export type TestcardConfig = z.infer<typeof TestcardConfigSchema>;

export const testcardPlugin: OpenPaperPlugin<TestcardConfig> = {
  manifest: {
    id: "testcard",
    name: "Spectra-6 Kalibrierungskarte",
    description:
      "Hochkontrastige Willkommens- und Kalibrierungskarte mit Spectra-6 Vollfarben, Verläufen und Gerätedaten.",
    category: "utility",
    icon: "Palette",
    recommendedPreset: "editorial-crisp",
    supportsSync: false,
    groups: [
      { id: "text", label: "Beschriftung" },
      { id: "elements", label: "Test- & Diagnose-Elemente" },
    ],
    fields: [
      {
        key: "headline",
        label: "Überschrift",
        type: "text",
        group: "text",
        width: "half",
        defaultValue: "OpenPaper Hub",
      },
      {
        key: "subtitle",
        label: "Untertitel",
        type: "text",
        group: "text",
        width: "half",
        defaultValue: "Lokale OpenPaper E-Paper Zentrale",
      },
      {
        key: "showColorBars",
        label: "Spectra-6 Farbbalken & Grauverlauf anzeigen",
        type: "boolean",
        group: "elements",
        width: "half",
        defaultValue: true,
      },
      {
        key: "showDeviceTelemetry",
        label: "Rahmen- & Batterie-Status einblenden",
        type: "boolean",
        group: "elements",
        width: "half",
        defaultValue: true,
      },
    ],
  },
  configSchema: TestcardConfigSchema,
  defaultConfig: TestcardConfigSchema.parse({}),
  async render(ctx) {
    const lang = ctx.language;
    const locale = lang === "en" ? "en-US" : "de-DE";
    const dev = ctx.device;
    const isLandscape = ctx.logicalWidth > ctx.logicalHeight;
    const isSmall = Math.min(ctx.logicalWidth, ctx.logicalHeight) <= 500;
    const inferredModel = isSmall ? "epd7" : dev?.model ?? "epd13";
    const inferredDeviceName =
      dev && (!isSmall || dev.model === "epd7")
        ? dev.name
        : isSmall
          ? "paperlesspaper OpenPaper 7"
          : "paperlesspaper OpenPaper L";
    const pad = isSmall ? 24 : 56;
    const nowText = new Intl.DateTimeFormat(locale, {
      timeZone: ctx.timezone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date());

    const batteryLine = dev?.lastVoltageMv
      ? `${(dev.lastVoltageMv / 1000).toFixed(2)} V (${dev.battery.percent ?? "?"}%)`
      : lang === "en"
        ? "No wakeup recorded yet"
        : "Noch kein Wakeup erfasst";
    const rssiLine = dev?.lastRssi !== null && dev?.lastRssi !== undefined ? `${dev.lastRssi} dBm` : "—";
    const fwLine = dev?.lastFirmwareVersion ? `v${dev.lastFirmwareVersion}` : "Offline Firmware";

    const subtitle =
      lang === "en" &&
      (ctx.config.subtitle === "Lokale OpenPaper E-Paper Zentrale" ||
        ctx.config.subtitle === "Lokale Unraid E-Paper Zentrale" ||
        ctx.config.subtitle === "Bereit für deinen Open Paper L")
        ? "paperlesspaper OpenPaper Control Hub"
        : ctx.config.subtitle;

    const colorSwatches =
      lang === "en"
        ? [
            { label: "BLACK", hex: "#000000", fg: "#FFFFFF" },
            { label: "WHITE", hex: "#FFFFFF", fg: "#000000", border: true },
            { label: "RED", hex: "#FF0000", fg: "#FFFFFF" },
            { label: "YELLOW", hex: "#FFFF00", fg: "#000000" },
            { label: "BLUE", hex: "#0000FF", fg: "#FFFFFF" },
            { label: "GREEN", hex: "#00FF00", fg: "#FFFFFF" },
          ]
        : [
            { label: "SCHWARZ", hex: "#000000", fg: "#FFFFFF" },
            { label: "WEISS", hex: "#FFFFFF", fg: "#000000", border: true },
            { label: "ROT", hex: "#FF0000", fg: "#FFFFFF" },
            { label: "GELB", hex: "#FFFF00", fg: "#000000" },
            { label: "BLAU", hex: "#0000FF", fg: "#FFFFFF" },
            { label: "GRÜN", hex: "#00FF00", fg: "#FFFFFF" },
          ];

    const html = `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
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
  .frame {
    width: 100%;
    height: 100%;
    padding: ${pad}px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    border: ${isSmall ? 4 : 8}px solid #000000;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    border-bottom: ${isSmall ? 3 : 5}px solid #000000;
    padding-bottom: ${isSmall ? 14 : 28}px;
  }
  .kicker {
    display: inline-block;
    background: #FF0000;
    color: #FFFFFF;
    font-weight: 800;
    font-size: ${isSmall ? 13 : 22}px;
    letter-spacing: 0.14em;
    padding: ${isSmall ? "4px 10px" : "8px 16px"};
    text-transform: uppercase;
    margin-bottom: ${isSmall ? 8 : 16}px;
  }
  h1 {
    font-size: ${isSmall ? 36 : isLandscape ? 72 : 82}px;
    line-height: 1.02;
    font-weight: 900;
    letter-spacing: -0.02em;
  }
  .subtitle {
    margin-top: ${isSmall ? 6 : 14}px;
    font-size: ${isSmall ? 16 : 28}px;
    font-weight: 600;
  }
  .badge-dim {
    border: ${isSmall ? 2 : 4}px solid #000000;
    padding: ${isSmall ? "8px 12px" : "14px 22px"};
    text-align: right;
    font-weight: 800;
    font-size: ${isSmall ? 14 : 24}px;
  }
  .badge-dim span {
    display: block;
    font-size: ${isSmall ? 11 : 17}px;
    font-weight: 600;
    margin-top: 4px;
  }
  .main-grid {
    display: grid;
    grid-template-columns: ${isLandscape ? "1.1fr 0.9fr" : "1fr"};
    gap: ${isSmall ? 16 : 36}px;
    flex: 1;
    margin: ${isSmall ? 14 : 34}px 0;
    align-content: space-evenly;
  }
  .section-label {
    font-size: ${isSmall ? 12 : 19}px;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    margin-bottom: ${isSmall ? 8 : 14}px;
  }
  .swatches {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: ${isSmall ? 6 : 14}px;
  }
  .swatch {
    height: ${isSmall ? 64 : isLandscape ? 140 : 170}px;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    padding-bottom: ${isSmall ? 6 : 12}px;
    font-weight: 800;
    font-size: ${isSmall ? 10 : 17}px;
    letter-spacing: 0.06em;
  }
  .grad-strip {
    margin-top: ${isSmall ? 10 : 20}px;
    height: ${isSmall ? 26 : 54}px;
    border: 3px solid #000000;
    background: linear-gradient(90deg, #000000 0%, #FFFFFF 35%, #FF0000 55%, #FFFF00 72%, #00FF00 86%, #0000FF 100%);
  }
  .typo-card {
    border: ${isSmall ? 2 : 4}px solid #000000;
    padding: ${isSmall ? 12 : 28}px;
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: ${isSmall ? 10 : 22}px;
  }
  .stat-label {
    font-size: ${isSmall ? 11 : 17}px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #000000;
  }
  .stat-val {
    font-size: ${isSmall ? 18 : 34}px;
    font-weight: 900;
    margin-top: 4px;
  }
  .accent-blue { color: #0000FF; }
  .accent-red { color: #FF0000; }
  .accent-green { color: #FFFFFF; background: #00FF00; display: inline-block; padding: 2px 10px; }
  .footer {
    border-top: ${isSmall ? 2 : 4}px solid #000000;
    padding-top: ${isSmall ? 10 : 20}px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: ${isSmall ? 12 : 20}px;
    font-weight: 700;
  }
  .pill {
    background: #0000FF;
    color: #FFFFFF;
    padding: ${isSmall ? "3px 8px" : "6px 14px"};
    font-weight: 800;
  }
</style>
</head>
<body>
  <div class="frame">
    <div class="header">
      <div>
        <div class="kicker">${lang === "en" ? "Spectra 6 · E-Paper Test Card" : "Spectra 6 · E-Paper Testbild"}</div>
        <h1>${escapeHtml(ctx.config.headline)}</h1>
        <div class="subtitle">${escapeHtml(subtitle)}</div>
      </div>
      <div class="badge-dim">
        ${ctx.logicalWidth} × ${ctx.logicalHeight}
        <span>${
          lang === "en"
            ? ctx.orientation === "portrait"
              ? "PORTRAIT"
              : "LANDSCAPE"
            : ctx.orientation === "portrait"
              ? "HOCHFORMAT"
              : "QUERFORMAT"
        } · ${escapeHtml(inferredModel)}</span>
      </div>
    </div>

    <div class="main-grid">
      ${
        ctx.config.showColorBars
          ? `<div>
              <div class="section-label">${
                lang === "en" ? "6 Native Spectra-6 Ink Colors" : "6 Native Spectra-6 Tintenfarben"
              }</div>
              <div class="swatches">
                ${colorSwatches
                  .map(
                    (s) =>
                      `<div class="swatch" style="background:${s.hex};color:${s.fg};${
                        s.border ? "border:3px solid #000000;" : ""
                      }">${s.label}</div>`
                  )
                  .join("")}
              </div>
              <div class="grad-strip"></div>
            </div>`
          : ""
      }

      ${
        ctx.config.showDeviceTelemetry
          ? `<div>
              <div class="section-label">${
                lang === "en" ? "Frame Status & Battery Telemetry" : "Gerätestatus & Batterie-Telemetrie"
              }</div>
              <div class="typo-card">
                <div>
                  <div class="stat-label">${lang === "en" ? "Frame & Channel" : "Gerät & Kanal"}</div>
                  <div class="stat-val accent-blue">${escapeHtml(inferredDeviceName)}</div>
                </div>
                <div>
                  <div class="stat-label">${lang === "en" ? "Battery" : "Batterie"}</div>
                  <div class="stat-val accent-red">${escapeHtml(batteryLine)}</div>
                </div>
                <div>
                  <div class="stat-label">${lang === "en" ? "Wi-Fi / Firmware" : "WLAN / Firmware"}</div>
                  <div class="stat-val">${escapeHtml(rssiLine)} · ${escapeHtml(fwLine)}</div>
                </div>
                <div>
                  <div class="stat-label">${lang === "en" ? "Power Mode" : "Betriebsart"}</div>
                  <div class="stat-val"><span class="accent-green">${
                    lang === "en" ? "100% BATTERY" : "100% BATTERIE"
                  }</span></div>
                </div>
              </div>
            </div>`
          : ""
      }
    </div>

    <div class="footer">
      <div>${lang === "en" ? "Rendered" : "Gerendert"}: ${escapeHtml(nowText)} (${escapeHtml(ctx.timezone)})</div>
      <div class="pill">/d/${escapeHtml(dev?.slug ?? "1")}/i.bmp</div>
    </div>
  </div>
</body>
</html>`;

    return {
      kind: "html",
      html,
      meta: {
        plugin: "testcard",
        headline: ctx.config.headline,
      },
    };
  },
};
