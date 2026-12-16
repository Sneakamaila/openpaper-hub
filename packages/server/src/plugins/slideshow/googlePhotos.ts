import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { HtmlRenderer } from "../../imaging/htmlRenderer.js";

export interface GooglePhotoCacheItem {
  id: string;
  fileName: string;
  sourceUrl: string;
}

export interface GooglePhotosManifest {
  albumUrl: string;
  syncedAt: string;
  items: GooglePhotoCacheItem[];
}

export function isValidGooglePhotosAlbumUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      (parsed.hostname === "photos.app.goo.gl" ||
        parsed.hostname === "photos.google.com" ||
        parsed.hostname.endsWith(".photos.google.com"))
    );
  } catch {
    return false;
  }
}

export function readGooglePhotosManifest(
  gphotosCacheDir: string,
  instanceId: string
): GooglePhotosManifest | null {
  const manifestPath = path.join(gphotosCacheDir, instanceId, "manifest.json");
  if (!fs.existsSync(manifestPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(manifestPath, "utf8")) as GooglePhotosManifest;
  } catch {
    return null;
  }
}

export function listCachedGooglePhotoPaths(
  gphotosCacheDir: string,
  instanceId: string
): string[] {
  const instanceDir = path.join(gphotosCacheDir, instanceId);
  const manifest = readGooglePhotosManifest(gphotosCacheDir, instanceId);
  if (!manifest) return [];
  return manifest.items
    .map((item) => path.join(instanceDir, item.fileName))
    .filter((p) => fs.existsSync(p));
}

export async function syncGooglePhotosAlbum(params: {
  albumUrl: string;
  instanceId: string;
  gphotosCacheDir: string;
  htmlRenderer: HtmlRenderer;
  maxImages?: number;
}): Promise<{ syncedCount: number; message: string }> {
  const { albumUrl, instanceId, gphotosCacheDir, htmlRenderer, maxImages = 250 } = params;
  if (!isValidGooglePhotosAlbumUrl(albumUrl)) {
    throw new Error(
      "Ungültige Google-Fotos-Album-URL. Erwartet wird z. B. https://photos.app.goo.gl/..."
    );
  }
  if (!htmlRenderer.isAvailable()) {
    throw new Error("Chromium ist für den Google-Fotos-Album-Sync erforderlich, aber nicht verfügbar.");
  }

  const instanceDir = path.join(gphotosCacheDir, instanceId);
  fs.mkdirSync(instanceDir, { recursive: true });

  const extractedUrls = await htmlRenderer.withBrowserPage(async (page) => {
    await page.goto(albumUrl.trim(), { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.waitForTimeout(2500);

    // Dismiss standard cookie banner if presented so album images can render
    const consentBtn = page
      .locator('button:has-text("Alle akzeptieren"), button:has-text("Accept all"), form button[type="submit"]')
      .first();
    if ((await consentBtn.count()) > 0) {
      await consentBtn.click().catch(() => undefined);
      await page.waitForTimeout(2500);
    }

    const collected = new Set<string>();
    let stagnantRounds = 0;
    let lastCount = 0;

    for (let step = 0; step < 30; step++) {
      const srcs = await page.evaluate(() => {
        return Array.from(document.querySelectorAll("img"))
          .map((img) => img.getAttribute("src") || "")
          .filter((src) => src.includes("lh3.googleusercontent.com"));
      });

      for (const src of srcs) {
        const cleanBase = src.split("=")[0];
        if (cleanBase && cleanBase.startsWith("https://")) {
          collected.add(`${cleanBase}=w1800-h1800`);
        }
      }

      if (collected.size >= maxImages) break;
      if (collected.size === lastCount) {
        stagnantRounds++;
        if (stagnantRounds >= 3) break;
      } else {
        stagnantRounds = 0;
        lastCount = collected.size;
      }

      await page.evaluate(() => window.scrollBy(0, Math.max(800, window.innerHeight * 1.5)));
      await page.waitForTimeout(1200);
    }

    return Array.from(collected).slice(0, maxImages);
  });

  if (extractedUrls.length === 0) {
    throw new Error(
      "Keine Bilder im Google-Fotos-Album gefunden. Prüfe, ob der Link öffentlich geteilt ist."
    );
  }

  const items: GooglePhotoCacheItem[] = [];
  const keepFiles = new Set<string>(["manifest.json"]);

  for (const url of extractedUrls) {
    const id = crypto.createHash("sha256").update(url).digest("hex").slice(0, 16);
    const fileName = `${id}.jpg`;
    const filePath = path.join(instanceDir, fileName);
    keepFiles.add(fileName);

    if (!fs.existsSync(filePath)) {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 OpenPaperHub/0.1" },
      });
      if (!res.ok) continue;
      const arrBuf = await res.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      if (buf.length < 512) continue;
      const tmpPath = `${filePath}.tmp`;
      fs.writeFileSync(tmpPath, buf);
      fs.renameSync(tmpPath, filePath);
    }

    items.push({ id, fileName, sourceUrl: url });
  }

  // Remove images no longer in the album
  for (const existing of fs.readdirSync(instanceDir)) {
    if (!keepFiles.has(existing)) {
      fs.rmSync(path.join(instanceDir, existing), { force: true });
    }
  }

  const manifest: GooglePhotosManifest = {
    albumUrl: albumUrl.trim(),
    syncedAt: new Date().toISOString(),
    items,
  };
  const tmpManifest = path.join(instanceDir, "manifest.json.tmp");
  fs.writeFileSync(tmpManifest, JSON.stringify(manifest, null, 2));
  fs.renameSync(tmpManifest, path.join(instanceDir, "manifest.json"));

  return {
    syncedCount: items.length,
    message: `${items.length} Fotos aus dem Google-Fotos-Album synchronisiert.`,
  };
}
