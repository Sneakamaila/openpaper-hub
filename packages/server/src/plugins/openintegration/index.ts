import { z } from "zod";
import type { AppLanguage } from "@openpaper/shared";
import type { OpenPaperPlugin } from "../types.js";
import { escapeHtml, truncateText } from "../utils/htmlHelpers.js";
import { cachedPluginData, fetchJsonWithTimeout } from "../utils/httpCache.js";

export const OpenIntegrationConfigSchema = z.object({
  manifestUrl: z
    .string()
    .default("https://integrations.paperlesspaper.de/quote/config.json"),
  settingsJson: z.string().default("{}"),
  customContentText: z.string().default(""),
  colorTheme: z.enum(["light", "dark"]).default("light"),
  waitTimeoutMs: z.coerce.number().int().min(3000).max(30000).default(15000),
});

export type OpenIntegrationConfig = z.infer<typeof OpenIntegrationConfigSchema>;

export interface OpenIntegrationManifest {
  name: string;
  version?: string;
  description?: string;
  renderPage: string;
  nativeSettings?: Record<string, unknown>;
}

export function validateHttpUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u;
  } catch {
    return null;
  }
}

export function parseUserSettingsJson(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Ignore malformed user JSON gracefully and fall back to manifest defaults
  }
  return {};
}

function renderIntegrationErrorHtml(
  width: number,
  height: number,
  lang: AppLanguage,
  reason: string
): string {
  const isEn = lang === "en";
  const isSmall = Math.min(width, height) <= 500;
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
    font-family: "Noto Sans", "DejaVu Sans", sans-serif;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: ${isSmall ? 24 : 56}px;
  }
  .card {
    width: 100%;
    border: 4px double #000000;
    padding: ${isSmall ? 20 : 42}px;
  }
  .badge {
    display: inline-block;
    background: #FF0000;
    color: #FFFFFF;
    font-size: ${isSmall ? 11 : 15}px;
    font-weight: 900;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    padding: 5px 12px;
    margin-bottom: 16px;
  }
  h1 {
    font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
    font-size: ${isSmall ? 22 : 40}px;
    font-weight: 900;
    margin-bottom: 12px;
  }
  p {
    font-size: ${isSmall ? 13 : 20}px;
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
  <div class="card">
    <div class="badge">${isEn ? "Open Integration · Notice" : "Open Integration · Hinweis"}</div>
    <h1>${isEn ? "Could not load Open Integration" : "Open Integration nicht ladbar"}</h1>
    <p>${
      isEn
        ? "Check that the manifest URL (config.json) points to a valid paperlesspaper Open Integration over HTTP/HTTPS and exposes a reachable renderPage."
        : "Bitte prüfen, ob die Manifest-URL (config.json) per HTTP/HTTPS erreichbar ist und eine gültige renderPage bereitstellt."
    }</p>
    <div class="detail">${escapeHtml(truncateText(reason, 140))}</div>
  </div>
</body>
</html>`;
}

export const openintegrationPlugin: OpenPaperPlugin<OpenIntegrationConfig> = {
  manifest: {
    id: "openintegration",
    name: "paperlesspaper Open Integration",
    description:
      "Lädt und rendert jede kompatible paperlesspaper Open Integration (config.json + renderPage via postMessage-Protokoll) komplett lokal auf deinen Rahmen.",
    category: "info",
    icon: "Puzzle",
    recommendedPreset: "auto",
    supportsSync: false,
    groups: [
      { id: "integration", label: "Open-Integration Quelle" },
      {
        id: "settings",
        label: "Einstellungen & Inhalt",
        description: "Optionale JSON-Konfiguration sowie optionaler Push-Text für die Integration.",
      },
      {
        id: "advanced",
        label: "Darstellung & Ladezeit",
        description: "Farbschema und maximales Render-Timeout für dynamische Web-Apps.",
        collapsible: true,
        activeKeys: ["colorTheme", "waitTimeoutMs"],
      },
    ],
    fields: [
      {
        key: "manifestUrl",
        label: "Manifest-URL (config.json)",
        type: "text",
        group: "integration",
        width: "full",
        required: true,
        defaultValue: "https://integrations.paperlesspaper.de/quote/config.json",
        placeholder: "https://integrations.paperlesspaper.de/quote/config.json",
        description:
          "Öffentliche HTTP/HTTPS-Adresse einer paperlesspaper Open Integration (config.json).",
      },
      {
        key: "settingsJson",
        label: "Integrations-Einstellungen (JSON)",
        type: "textarea",
        group: "settings",
        width: "full",
        defaultValue: "{}",
        placeholder: '{"index": 7}',
        description:
          "Optionale Key/Value-Parameter als JSON-Objekt (überschreibt nativeSettings aus dem Manifest).",
      },
      {
        key: "customContentText",
        label: "Optionaler Text für Push-Integrationen (integrationContent)",
        type: "text",
        group: "settings",
        width: "full",
        defaultValue: "",
        placeholder: "z. B. Kurze Notiz oder Einkaufsliste",
        description:
          "Wird bei Integrationen, die integrationContent unterstützen, per postMessage übergeben.",
      },
      {
        key: "colorTheme",
        label: "Bevorzugtes Farbschema",
        type: "select",
        group: "advanced",
        width: "half",
        defaultValue: "light",
        options: [
          { value: "light", label: "Hell (E-Paper optimiert · Empfohlen)" },
          { value: "dark", label: "Dunkel (Dark Mode)" },
        ],
      },
      {
        key: "waitTimeoutMs",
        label: "Max. Wartezeit pro Render (ms)",
        type: "number",
        group: "advanced",
        width: "half",
        min: 3000,
        max: 30000,
        step: 1000,
        defaultValue: 15000,
      },
    ],
  },
  configSchema: OpenIntegrationConfigSchema,
  defaultConfig: OpenIntegrationConfigSchema.parse({}),

  async render(ctx) {
    const manifestUrl = validateHttpUrl(ctx.config.manifestUrl);
    if (!manifestUrl) {
      return {
        kind: "html",
        html: renderIntegrationErrorHtml(
          ctx.logicalWidth,
          ctx.logicalHeight,
          ctx.language,
          ctx.language === "en"
            ? "Invalid manifest URL (only HTTP/HTTPS URLs allowed)."
            : "Ungültige Manifest-URL (nur HTTP/HTTPS erlaubt)."
        ),
        meta: { error: true, errorReason: "invalid-manifest-url" },
      };
    }

    let manifest: OpenIntegrationManifest;
    try {
      const { data } = await cachedPluginData<OpenIntegrationManifest>(
        ctx.pluginCacheDir,
        `openintegration-manifest-${manifestUrl.toString()}`,
        15 * 60 * 1000,
        () => fetchJsonWithTimeout<OpenIntegrationManifest>(manifestUrl.toString(), 10_000)
      );
      manifest = data;
    } catch (err) {
      return {
        kind: "html",
        html: renderIntegrationErrorHtml(
          ctx.logicalWidth,
          ctx.logicalHeight,
          ctx.language,
          err instanceof Error ? err.message : String(err)
        ),
        meta: { error: true, errorReason: "manifest-fetch-failed" },
      };
    }

    if (!manifest || typeof manifest.renderPage !== "string" || !manifest.renderPage.trim()) {
      return {
        kind: "html",
        html: renderIntegrationErrorHtml(
          ctx.logicalWidth,
          ctx.logicalHeight,
          ctx.language,
          ctx.language === "en"
            ? "Manifest does not define renderPage."
            : "Manifest enthält kein renderPage-Feld."
        ),
        meta: { error: true, errorReason: "missing-render-page" },
      };
    }

    let resolvedRenderUrl: URL | null = null;
    try {
      const candidate = new URL(manifest.renderPage.trim(), manifestUrl);
      resolvedRenderUrl = validateHttpUrl(candidate.toString());
    } catch {
      resolvedRenderUrl = null;
    }

    if (!resolvedRenderUrl) {
      return {
        kind: "html",
        html: renderIntegrationErrorHtml(
          ctx.logicalWidth,
          ctx.logicalHeight,
          ctx.language,
          ctx.language === "en"
            ? "Resolved renderPage URL must use HTTP or HTTPS."
            : "Aufgelöste renderPage-URL muss HTTP oder HTTPS verwenden."
        ),
        meta: { error: true, errorReason: "invalid-render-url" },
      };
    }

    if (!ctx.htmlRenderer.isAvailable()) {
      return {
        kind: "html",
        html: renderIntegrationErrorHtml(
          ctx.logicalWidth,
          ctx.logicalHeight,
          ctx.language,
          ctx.language === "en"
            ? "Headless Chromium is required to render Open Integrations."
            : "Headless Chromium wird zum Rendern von Open Integrations benötigt."
        ),
        meta: { error: true, errorReason: "chromium-unavailable" },
      };
    }

    const nativeSettings =
      manifest.nativeSettings && typeof manifest.nativeSettings === "object"
        ? manifest.nativeSettings
        : {};
    const userSettings = parseUserSettingsJson(ctx.config.settingsJson);
    const mergedSettings: Record<string, unknown> = {
      ...nativeSettings,
      ...userSettings,
    };

    const initPayload: Record<string, unknown> = {
      id: ctx.instanceId,
      draft: false,
      updatedAt: new Date().toISOString(),
      meta: {
        pluginConfigUrl: manifestUrl.toString(),
        pluginSettings: mergedSettings,
        language: ctx.language,
        lut: "default",
        orientation: ctx.orientation,
        frameKind: ctx.device?.model ?? "epd13",
        pluginManifest: {
          name: manifest.name || "Open Integration",
          version: manifest.version || "1.0.0",
          description: manifest.description || "",
          renderPage: manifest.renderPage,
        },
      },
    };

    if (ctx.config.customContentText.trim()) {
      initPayload.integrationContent = {
        text: ctx.config.customContentText.trim(),
      };
    }

    try {
      const buffer = await ctx.htmlRenderer.renderOpenIntegrationToPng({
        renderUrl: resolvedRenderUrl.toString(),
        initPayload,
        width: ctx.logicalWidth,
        height: ctx.logicalHeight,
        language: ctx.language,
        colorScheme: ctx.config.colorTheme,
        timeoutMs: ctx.config.waitTimeoutMs,
      });

      return {
        kind: "image",
        buffer,
        fit: "cover",
        meta: {
          integrationName: manifest.name || "Open Integration",
          integrationVersion: manifest.version || "1.0.0",
          renderUrl: resolvedRenderUrl.toString(),
        },
      };
    } catch (err) {
      return {
        kind: "html",
        html: renderIntegrationErrorHtml(
          ctx.logicalWidth,
          ctx.logicalHeight,
          ctx.language,
          err instanceof Error ? err.message : String(err)
        ),
        meta: { error: true, errorReason: "render-failed" },
      };
    }
  },
};
