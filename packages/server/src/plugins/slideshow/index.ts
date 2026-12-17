import fs from "node:fs";
import path from "node:path";
import exifr from "exifr";
import sharp from "sharp";
import { z } from "zod";
import type { OpenPaperPlugin } from "../types.js";
import {
  isValidGooglePhotosAlbumUrl,
  listCachedGooglePhotoPaths,
  syncGooglePhotosAlbum,
} from "./googlePhotos.js";

export const SlideshowConfigSchema = z.object({
  source: z.enum(["local", "google-photos", "combined"]).default("local"),
  localSubfolder: z.string().max(200).default(""),
  googlePhotosUrl: z.string().max(400).default(""),
  syncIntervalMinutes: z.number().int().min(15).max(10080).default(360),
  order: z.enum(["shuffle", "sequential"]).default("shuffle"),
  orientationFilter: z
    .enum(["prefer-matching", "only-matching", "all"])
    .default("prefer-matching"),
  fitMode: z
    .enum(["contain-passepartout", "cover", "contain-clean"])
    .default("contain-passepartout"),
  showCaption: z.boolean().default(true),
  captionMode: z.enum(["date-and-name", "date-only", "filename-only"]).default("date-and-name"),
});

export type SlideshowConfig = z.infer<typeof SlideshowConfigSchema>;

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif", ".tif", ".tiff"]);

function scanLocalImages(mediaRoot: string, subfolder: string): string[] {
  const cleanSub = subfolder.replace(/^[/\\]+/, "");
  const resolvedRoot = path.resolve(mediaRoot);
  const targetDir = cleanSub ? path.resolve(resolvedRoot, cleanSub) : resolvedRoot;

  // Prevent path traversal outside MEDIA_DIR
  if (targetDir !== resolvedRoot && !targetDir.startsWith(resolvedRoot + path.sep)) {
    return [];
  }
  if (!fs.existsSync(targetDir)) return [];

  const found: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 5) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".") || entry.name === "@eaDir") continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, depth + 1);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (IMAGE_EXTENSIONS.has(ext)) {
          found.push(fullPath);
        }
      }
    }
  };

  walk(targetDir, 0);
  found.sort();
  return found;
}

function escapeXml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function getOrientedDimensions(
  filePath: string
): Promise<{ width: number; height: number } | null> {
  try {
    const meta = await sharp(filePath).metadata();
    if (!meta.width || !meta.height) return null;
    const swapped = meta.orientation !== undefined && meta.orientation >= 5 && meta.orientation <= 8;
    return {
      width: swapped ? meta.height : meta.width,
      height: swapped ? meta.width : meta.height,
    };
  } catch {
    return null;
  }
}

async function extractCaption(
  filePath: string,
  mode: SlideshowConfig["captionMode"],
  timezone: string,
  lang: "de" | "en" = "de"
): Promise<{ left: string; right: string }> {
  const baseName = path.basename(filePath, path.extname(filePath)).replace(/[_-]+/g, " ");
  const looksLikeHash = /^[0-9a-f]{12,}$/i.test(baseName.trim());

  let dateStr = "";
  let cameraStr = "";
  try {
    const exif = (await exifr.parse(filePath, [
      "DateTimeOriginal",
      "CreateDate",
      "Model",
    ])) as { DateTimeOriginal?: Date; CreateDate?: Date; Model?: string } | undefined;

    const dt = exif?.DateTimeOriginal ?? exif?.CreateDate;
    if (dt instanceof Date && !Number.isNaN(dt.getTime())) {
      dateStr = new Intl.DateTimeFormat(lang === "en" ? "en-US" : "de-DE", {
        timeZone: timezone,
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(dt);
    }
    if (exif?.Model) {
      cameraStr = exif.Model.trim();
    }
  } catch {
    // ignore missing EXIF
  }

  if (mode === "filename-only") {
    return { left: looksLikeHash ? (lang === "en" ? "Gallery" : "Galerie") : baseName, right: "" };
  }
  if (mode === "date-only") {
    return { left: dateStr || (looksLikeHash ? "" : baseName), right: "" };
  }

  const left = dateStr || (looksLikeHash ? (lang === "en" ? "OpenPaper Gallery" : "OpenPaper Galerie") : baseName);
  const right = dateStr && !looksLikeHash ? baseName : cameraStr;
  return { left, right };
}

async function buildEmptyStateImage(
  width: number,
  height: number,
  message: string,
  lang: "de" | "en" = "de"
): Promise<Buffer> {
  const pad = Math.round(Math.min(width, height) * 0.08);
  const titleSize = Math.round(Math.min(width, height) * 0.042);
  const bodySize = Math.round(Math.min(width, height) * 0.024);
  const heading = lang === "en" ? "Slideshow ready" : "Slideshow bereit";

  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="#FFFFFF"/>
    <rect x="${pad}" y="${pad}" width="${width - pad * 2}" height="${height - pad * 2}" fill="none" stroke="#000000" stroke-width="4"/>
    <text x="50%" y="44%" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="${titleSize}" font-weight="bold" fill="#000000">${heading}</text>
    <text x="50%" y="52%" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="${bodySize}" fill="#000000">${escapeXml(message)}</text>
  </svg>`;

  return sharp(Buffer.from(svg)).png().toBuffer();
}

export const slideshowPlugin: OpenPaperPlugin<SlideshowConfig> = {
  manifest: {
    id: "slideshow",
    name: "Bilder-Slideshow",
    description:
      "Hochauflösende Foto-Galerie aus einem lokalen Medienordner (/media) oder einem geteilten Google-Fotos-Album mit Passepartout & Orientierungsfilter.",
    category: "media",
    icon: "Images",
    recommendedPreset: "photo-calibrated",
    supportsSync: true,
    groups: [
      { id: "source", label: "Bildquelle" },
      { id: "layout", label: "Darstellung & Bildunterschrift" },
      { id: "selection", label: "Auswahl & Reihenfolge" },
    ],
    fields: [
      {
        key: "source",
        label: "Bildquelle",
        type: "select",
        group: "source",
        width: "full",
        defaultValue: "local",
        options: [
          { value: "local", label: "Lokaler Medienordner (/media)" },
          { value: "google-photos", label: "Geteiltes Google-Fotos-Album" },
          { value: "combined", label: "Kombiniert (Lokal + Google Fotos)" },
        ],
      },
      {
        key: "localSubfolder",
        label: "Unterordner in /media",
        type: "folder",
        group: "source",
        width: "full",
        visibleWhen: [{ field: "source", notEquals: "google-photos" }],
        placeholder: "z. B. Urlaub/2026 (leer = gesamter /media-Ordner)",
        defaultValue: "",
      },
      {
        key: "googlePhotosUrl",
        label: "Google-Fotos-Album-Link",
        type: "text",
        group: "source",
        width: "full",
        visibleWhen: [{ field: "source", notEquals: "local" }],
        placeholder: "https://photos.app.goo.gl/...",
        description:
          "Experimentell (inoffizieller Abruf über lokalen Browser): Öffentlich geteiltes Google-Fotos-Album. Nutzung auf eigene Verantwortung unter Beachtung der Google-Nutzungsbedingungen und Bildrechte.",
        defaultValue: "",
      },
      {
        key: "syncIntervalMinutes",
        label: "Abgleich-Intervall (Minuten)",
        type: "number",
        group: "source",
        width: "full",
        visibleWhen: [{ field: "source", notEquals: "local" }],
        min: 15,
        max: 10080,
        defaultValue: 360,
      },
      {
        key: "fitMode",
        label: "Darstellung & Rahmen",
        type: "select",
        group: "layout",
        width: "full",
        defaultValue: "contain-passepartout",
        options: [
          { value: "contain-passepartout", label: "Museums-Passepartout (weißer Rand + Haarlinie)" },
          { value: "cover", label: "Randlos füllend (Cover / Zuschneiden)" },
          { value: "contain-clean", label: "Vollständig einpassen (ohne Linie)" },
        ],
      },
      {
        key: "showCaption",
        label: "Dezenten Bildtitel & Aufnahmedatum einblenden",
        type: "boolean",
        group: "layout",
        width: "full",
        visibleWhen: [{ field: "fitMode", notEquals: "cover" }],
        defaultValue: true,
      },
      {
        key: "captionMode",
        label: "Bildunterschrift-Inhalt",
        type: "select",
        group: "layout",
        width: "full",
        visibleWhen: [
          { field: "fitMode", notEquals: "cover" },
          { field: "showCaption", equals: true },
        ],
        defaultValue: "date-and-name",
        options: [
          { value: "date-and-name", label: "Aufnahmedatum & Titel" },
          { value: "date-only", label: "Nur Datum" },
          { value: "filename-only", label: "Nur Dateiname" },
        ],
      },
      {
        key: "order",
        label: "Reihenfolge",
        type: "select",
        group: "selection",
        width: "half",
        defaultValue: "shuffle",
        options: [
          { value: "shuffle", label: "Zufällig (ohne Wiederholung bis Zyklusende)" },
          { value: "sequential", label: "Alphabetisch / der Reihe nach" },
        ],
      },
      {
        key: "orientationFilter",
        label: "Ausrichtungs-Filter",
        type: "select",
        group: "selection",
        width: "half",
        defaultValue: "prefer-matching",
        options: [
          { value: "prefer-matching", label: "Passende Ausrichtung bevorzugen (Hoch/Quer)" },
          { value: "only-matching", label: "Nur passende Ausrichtung zeigen" },
          { value: "all", label: "Alle Fotos zeigen" },
        ],
      },
    ],
  },
  configSchema: SlideshowConfigSchema,
  defaultConfig: SlideshowConfigSchema.parse({}),

  async sync(ctx) {
    if (!ctx.config.googlePhotosUrl || !isValidGooglePhotosAlbumUrl(ctx.config.googlePhotosUrl)) {
      return { syncedCount: 0, message: "Kein Google-Fotos-Album konfiguriert." };
    }
    const res = await syncGooglePhotosAlbum({
      albumUrl: ctx.config.googlePhotosUrl,
      instanceId: ctx.instanceId,
      gphotosCacheDir: ctx.gphotosCacheDir,
      htmlRenderer: ctx.htmlRenderer,
    });
    ctx.updateState({
      lastGPhotosSyncAt: new Date().toISOString(),
      gphotosCount: res.syncedCount,
    });
    return res;
  },

  async render(ctx) {
    const cfg = ctx.config;
    const candidates: string[] = [];

    if (cfg.source === "local" || cfg.source === "combined") {
      candidates.push(...scanLocalImages(ctx.mediaDir, cfg.localSubfolder));
    }
    if (cfg.source === "google-photos" || cfg.source === "combined") {
      candidates.push(...listCachedGooglePhotoPaths(ctx.gphotosCacheDir, ctx.instanceId));
    }

    if (candidates.length === 0) {
      const msg =
        ctx.language === "en"
          ? cfg.source === "google-photos"
            ? "Add a Google Photos album link and run Sync."
            : "No photos found in configured /media folder."
          : cfg.source === "google-photos"
            ? "Bitte Google-Fotos-Link eintragen und Album synchronisieren."
            : "Keine Bilder im konfigurierten /media Ordner gefunden.";
      const fallbackBuf = await buildEmptyStateImage(
        ctx.logicalWidth,
        ctx.logicalHeight,
        msg,
        ctx.language
      );
      return {
        kind: "image",
        buffer: fallbackBuf,
        fit: "contain",
        meta: { empty: true, candidateCount: 0 },
      };
    }

    // Filter / prefer matching orientation when requested
    let pool = candidates;
    if (cfg.orientationFilter !== "all") {
      const frameIsPortrait = ctx.logicalHeight >= ctx.logicalWidth;
      const matching: string[] = [];
      for (const file of candidates) {
        const dims = await getOrientedDimensions(file);
        if (!dims) continue;
        const imgIsPortrait = dims.height >= dims.width;
        if (imgIsPortrait === frameIsPortrait) {
          matching.push(file);
        }
      }
      if (matching.length > 0) {
        pool = matching;
      } else if (cfg.orientationFilter === "only-matching") {
        const noMatchMsg =
          ctx.language === "en"
            ? `No matching ${frameIsPortrait ? "portrait" : "landscape"} photos found.`
            : `Keine passenden ${frameIsPortrait ? "Hochformat" : "Querformat"}-Fotos vorhanden.`;
        const fallbackBuf = await buildEmptyStateImage(
          ctx.logicalWidth,
          ctx.logicalHeight,
          noMatchMsg,
          ctx.language
        );
        return {
          kind: "image",
          buffer: fallbackBuf,
          fit: "contain",
          meta: { empty: true, candidateCount: candidates.length },
        };
      }
    }

    // Pick next photo deterministically or from a persisted deck without repeats
    const prevDeck = Array.isArray(ctx.state.deck) ? (ctx.state.deck as string[]) : [];
    const cursor = typeof ctx.state.cursor === "number" ? ctx.state.cursor : 0;

    let selectedPath: string;
    if (cfg.order === "sequential") {
      const idx = cursor % pool.length;
      selectedPath = pool[idx]!;
      ctx.updateState({
        cursor: (idx + 1) % pool.length,
        lastFile: path.basename(selectedPath),
        poolCount: pool.length,
      });
    } else {
      const poolSet = new Set(pool);
      let validDeck = prevDeck.filter((p) => poolSet.has(p));
      if (validDeck.length === 0) {
        validDeck = [...pool];
        for (let i = validDeck.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = validDeck[i]!;
          validDeck[i] = validDeck[j]!;
          validDeck[j] = tmp;
        }
      }
      selectedPath = validDeck[0]!;
      ctx.updateState({
        deck: validDeck.slice(1),
        lastFile: path.basename(selectedPath),
        poolCount: pool.length,
      });
    }

    // Compose output at exact logicalWidth x logicalHeight
    if (cfg.fitMode === "cover") {
      const covered = await sharp(selectedPath)
        .rotate()
        .resize(ctx.logicalWidth, ctx.logicalHeight, { fit: "cover", position: "attention" })
        .png()
        .toBuffer();
      return {
        kind: "image",
        buffer: covered,
        fit: "cover",
        meta: {
          fileName: path.basename(selectedPath),
          poolCount: pool.length,
          fitMode: cfg.fitMode,
        },
      };
    }

    const isPassepartout = cfg.fitMode === "contain-passepartout";
    const sidePad = isPassepartout ? Math.round(ctx.logicalWidth * 0.075) : 0;
    const topPad = isPassepartout ? Math.round(ctx.logicalHeight * 0.065) : 0;
    const captionBand = cfg.showCaption ? Math.round(ctx.logicalHeight * 0.075) : 0;
    const bottomPad = isPassepartout
      ? Math.round(ctx.logicalHeight * 0.075) + captionBand
      : captionBand;

    const maxInnerW = Math.max(100, ctx.logicalWidth - sidePad * 2);
    const maxInnerH = Math.max(100, ctx.logicalHeight - topPad - bottomPad);

    const { data: resizedBuf, info: resizedInfo } = await sharp(selectedPath)
      .rotate()
      .resize(maxInnerW, maxInnerH, { fit: "inside", withoutEnlargement: false })
      .png()
      .toBuffer({ resolveWithObject: true });

    const imgLeft = Math.round((ctx.logicalWidth - resizedInfo.width) / 2);
    const imgTop = topPad + Math.round((maxInnerH - resizedInfo.height) / 2);

    const overlays: sharp.OverlayOptions[] = [
      { input: resizedBuf, left: imgLeft, top: imgTop },
    ];

    // Add hairline frame and/or museum caption as crisp SVG overlay
    const svgParts: string[] = [];
    if (isPassepartout) {
      svgParts.push(
        `<rect x="${imgLeft - 2}" y="${imgTop - 2}" width="${resizedInfo.width + 4}" height="${
          resizedInfo.height + 4
        }" fill="none" stroke="#000000" stroke-width="2"/>`
      );
    }

    if (cfg.showCaption) {
      const cap = await extractCaption(selectedPath, cfg.captionMode, ctx.timezone, ctx.language);
      const fontSize = Math.max(14, Math.round(Math.min(ctx.logicalWidth, ctx.logicalHeight) * 0.02));
      const textY = ctx.logicalHeight - Math.round((bottomPad - captionBand * 0.25) / 2);
      const textXLeft = isPassepartout ? imgLeft : Math.round(ctx.logicalWidth * 0.04);
      const textXRight = isPassepartout
        ? imgLeft + resizedInfo.width
        : Math.round(ctx.logicalWidth * 0.96);

      if (cap.left) {
        svgParts.push(
          `<text x="${textXLeft}" y="${textY}" font-family="DejaVu Sans, Arial, sans-serif" font-size="${fontSize}" font-weight="600" fill="#000000">${escapeXml(
            cap.left
          )}</text>`
        );
      }
      if (cap.right) {
        svgParts.push(
          `<text x="${textXRight}" y="${textY}" text-anchor="end" font-family="DejaVu Sans, Arial, sans-serif" font-size="${Math.round(
            fontSize * 0.9
          )}" fill="#000000">${escapeXml(cap.right)}</text>`
        );
      }
    }

    if (svgParts.length > 0) {
      const overlaySvg = `<svg width="${ctx.logicalWidth}" height="${ctx.logicalHeight}" xmlns="http://www.w3.org/2000/svg">${svgParts.join(
        ""
      )}</svg>`;
      overlays.push({ input: Buffer.from(overlaySvg), left: 0, top: 0 });
    }

    const composed = await sharp({
      create: {
        width: ctx.logicalWidth,
        height: ctx.logicalHeight,
        channels: 3,
        background: { r: 255, g: 255, b: 255 },
      },
    })
      .composite(overlays)
      .png()
      .toBuffer();

    return {
      kind: "image",
      buffer: composed,
      fit: "contain",
      meta: {
        fileName: path.basename(selectedPath),
        poolCount: pool.length,
        fitMode: cfg.fitMode,
      },
    };
  },
};
