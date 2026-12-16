import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assetsDir = path.join(rootDir, "assets");
const webPublicDir = path.join(rootDir, "packages", "web", "public");

fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(webPublicDir, { recursive: true });

const BRAND_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <defs>
    <linearGradient id="bg" x1="64" y1="32" x2="448" y2="480" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1b202c"/>
      <stop offset="55%" stop-color="#10131b"/>
      <stop offset="100%" stop-color="#090b10"/>
    </linearGradient>
    <linearGradient id="rim" x1="0" y1="0" x2="0" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.04"/>
    </linearGradient>
    <linearGradient id="bezel" x1="96" y1="68" x2="416" y2="444" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#e3cba8"/>
      <stop offset="50%" stop-color="#c9ab80"/>
      <stop offset="100%" stop-color="#a8885c"/>
    </linearGradient>
  </defs>

  <!-- Obsidian Squircle Base -->
  <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#bg)"/>
  <rect x="17" y="17" width="478" height="478" rx="111" stroke="url(#rim)" stroke-width="2"/>

  <!-- Subtle Wall Shadow behind Frame -->
  <rect x="98" y="76" width="320" height="372" rx="34" fill="#000000" fill-opacity="0.48"/>

  <!-- Architectural Oak E-Paper Frame -->
  <rect x="96" y="68" width="320" height="372" rx="32" fill="url(#bezel)"/>
  <rect x="97.5" y="69.5" width="317" height="369" rx="30.5" stroke="#ffffff" stroke-opacity="0.28" stroke-width="3"/>

  <!-- Warm Gallery Passepartout Mat -->
  <rect x="116" y="88" width="280" height="332" rx="16" fill="#f5f2eb"/>

  <!-- Recessed Spectra-6 Canvas -->
  <rect x="134" y="106" width="244" height="296" rx="8" fill="#fbf9f5" stroke="#18181b" stroke-opacity="0.12" stroke-width="2"/>

  <!-- Bauhaus Spectra-6 Geometric Composition -->
  <!-- Top Left: Deep Ink Black -->
  <rect x="148" y="120" width="102" height="108" rx="6" fill="#14161c"/>
  <!-- Top Right: Spectra Crimson Red -->
  <rect x="262" y="120" width="102" height="108" rx="6" fill="#dc2626"/>
  <!-- Middle Bar: Spectra Amber Yellow -->
  <rect x="148" y="240" width="216" height="44" rx="6" fill="#eab308"/>
  <!-- Bottom Left: Spectra Cobalt Blue -->
  <rect x="148" y="296" width="132" height="92" rx="6" fill="#2563eb"/>
  <!-- Bottom Right: Spectra Emerald Green -->
  <rect x="292" y="296" width="72" height="92" rx="6" fill="#16a34a"/>
</svg>
`;

async function main() {
  const svgBuffer = Buffer.from(BRAND_SVG);

  // 1. Unraid Docker Icon (512x512)
  await sharp(svgBuffer, { density: 288 })
    .resize(512, 512)
    .png({ compressionLevel: 9 })
    .toFile(path.join(assetsDir, "icon.png"));

  // 2. Web Favicons & PWA Icons
  fs.writeFileSync(path.join(webPublicDir, "favicon.svg"), BRAND_SVG);

  await sharp(svgBuffer, { density: 288 })
    .resize(32, 32)
    .png({ compressionLevel: 9 })
    .toFile(path.join(webPublicDir, "favicon-32x32.png"));

  await sharp(svgBuffer, { density: 288 })
    .resize(180, 180)
    .png({ compressionLevel: 9 })
    .toFile(path.join(webPublicDir, "apple-touch-icon.png"));

  await sharp(svgBuffer, { density: 288 })
    .resize(192, 192)
    .png({ compressionLevel: 9 })
    .toFile(path.join(webPublicDir, "icon-192.png"));

  await sharp(svgBuffer, { density: 288 })
    .resize(512, 512)
    .png({ compressionLevel: 9 })
    .toFile(path.join(webPublicDir, "icon-512.png"));

  const manifest = {
    name: "OpenPaper Hub",
    short_name: "OpenPaper",
    description: "Modulare Unraid E-Paper Zentrale für Open Paper L",
    start_url: "/",
    display: "standalone",
    background_color: "#0a0c10",
    theme_color: "#0a0c10",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
  fs.writeFileSync(
    path.join(webPublicDir, "manifest.webmanifest"),
    JSON.stringify(manifest, null, 2) + "\n"
  );

  console.log("Generated brand icon and favicon suite successfully.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
