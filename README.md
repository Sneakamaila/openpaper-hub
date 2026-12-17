<div align="center">

<img src="assets/icon.png" alt="OpenPaper Hub" width="96" />

# OpenPaper Hub

**Modular, battery-first Docker control hub and Web Studio for paperlesspaper OpenPaper L & OpenPaper 7 E-Ink frames.**

[![CI & Docker Image](https://github.com/Sneakamaila/openpaper-hub/actions/workflows/ci-and-docker.yml/badge.svg)](https://github.com/Sneakamaila/openpaper-hub/actions/workflows/ci-and-docker.yml)
[![GHCR Image](https://img.shields.io/badge/ghcr.io-openpaper--hub-blue?logo=docker)](https://github.com/Sneakamaila/openpaper-hub/pkgs/container/openpaper-hub)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2020-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Monorepo-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/License-PolyForm%20Noncommercial%201.0.0-orange.svg)](./LICENSE)

</div>

> [!NOTE]
> **Unofficial Community Project & Trademark Notice:** OpenPaper Hub is an independent, non-commercial open-source project and is **not affiliated with, endorsed by, or sponsored by paperlesspaper, The Wire UG (haftungsbeschränkt), Polyxo Studios GmbH**, E Ink, Plex, Google, or any listed museum or data provider. All product names and trademarks belong to their respective owners and are used solely to indicate hardware compatibility.

OpenPaper Hub replaces cloud dependencies with a fast, self-hosted controller engineered specifically for battery-powered **paperlesspaper OpenPaper L** (`13.3"`, `1200×1600`) and **OpenPaper 7** (`7.3"`, `800×480`) picture frames running the official [Offline Firmware](https://github.com/paperlesspaper/paperlesspaper-firmware-offline).

Deploy it on **any Docker-compatible host** — Linux servers, Synology / QNAP NAS, Proxmox VE, Raspberry Pi, Portainer, Docker Desktop, or Unraid — and manage multiple frames, schedules, Spectra-6 calibration, and 11 built-in content modules from a responsive, bilingual (`DE` / `EN`) Web UI.

<p align="center">
  <img src="assets/screenshots/dashboard-hero-light.png" alt="OpenPaper Hub Dashboard — Realistic OpenPaper L frame simulation, battery and Wi-Fi telemetry, and 24-hour wakeup timeline" width="100%" />
  <br />
  <em>Simulated view of the OpenPaper Hub Web Studio showcasing a paperlesspaper OpenPaper L (13.3" Matte Black Grain, Portrait) with live Spectra-6 preview, battery &amp; Wi-Fi telemetry, and 24-hour wakeup timeline.</em>
</p>

---

## Table of Contents

- [Key Capabilities](#key-capabilities)
- [Web Studio & Screenshots](#web-studio--screenshots)
- [Built-in Modules](#built-in-modules)
- [Quick Start (Docker)](#quick-start-docker)
  - [Option A: Docker Compose (Recommended)](#option-a-docker-compose-recommended)
  - [Option B: Docker CLI (`docker run`)](#option-b-docker-cli-docker-run)
  - [Option C: Unraid (Community Applications / Compose Manager)](#option-c-unraid-community-applications--compose-manager)
  - [Option D: Building Locally (ARM64 / Raspberry Pi / Custom)](#option-d-building-locally-arm64--raspberry-pi--custom)
- [Configuration](#configuration)
- [Connecting Your paperlesspaper Frame](#connecting-your-paperlesspaper-frame)
- [Project Architecture](#project-architecture)
- [Development & Testing](#development--testing)
- [Authoring Custom Plugins](#authoring-custom-plugins)
- [Security & Privacy](#security--privacy)
- [Legal, Trademarks & Safety Disclaimer](#legal-trademarks--safety-disclaimer)
- [License](#license)

---

## Key Capabilities

- **Battery-First Firmware Gateway:**
  - **Predictive Pre-Rendering:** Renders scheduled artwork into native **4-bit top-down BMP** ahead of wakeup windows so ESP32 frames receive images in milliseconds rather than waiting through headless renders or HTTP timeouts.
  - **`HTTP 304 Not Modified` + `X-OpenPaper-Sleep-Seconds`:** Unchanged screens skip BMP transfers, flash writes, and unnecessary full E-Ink panel refreshes while dynamically pacing sleep intervals.
  - **Quiet Hours, Battery Eco Mode & 4.00 V Cutoff Alerts:** Skips overnight wakeups completely, stretches sleep intervals automatically when voltage drops below configurable NiMH or Alkaline thresholds, and flags firmware hardware cutoff (`<= 4.00 V`) in both Web UI and logs.
  - **Configurable Button Wakeups & Multi-Module Rotation:** Rotate any selection of enabled modules sequentially or via anti-repeat shuffle, and choose per frame how physical button presses (`rotate-next`, `rerender`, `keep`) behave with automatic 10-second duplicate-GET debouncing.
  - **Instant Quick Send (`Spontan senden`):** Drop any photo, poster, or note directly onto a frame card (or `POST /api/devices/by-slug/:slug/quick-send`) to override the schedule temporarily with automatic expiry back to normal rotation.
- **`epdoptimize` 1.4-Grade Spectra-6 Imaging:**
  - **Pure-TS Convex-Hull & Signed Float Diffusion Pipeline:** Projects source pixels onto the display palette's convex hull prior to error propagation, runs signed `Float64Array` serpentine dithering (`Floyd-Steinberg`, `Sierra-3`, `Atkinson`, `Stucki`, `Blue Noise 64×64`, or `Nearest`), matches colors via perceptual **CIELAB ΔE**, **Chroma**, or **Redmean**, and detects flat UI/typography regions (`protectTextAndGraphics`) to eliminate dithering grain around crisp text.
  - **3-Stage Automatic Image Rescue (`photoRescue`):** Diagnoses washed-out, sepia/parchment, or low-contrast images before HTML embedding as well as via a post-dither Quality Gate (`autoImageRescue`), flattens uneven paper lighting with an 85th-percentile local envelope, preserves genuine chromatic ink accents, and applies clean 2-ink B&W halftoning on monochrome drawings while leaving healthy color photography and route maps untouched.
  - **Model-Specific DKE Spectra-6 Profiles & Presets:** Uses Spyder Checkr 24 measured panel palettes for **OpenPaper L** (`DEPG1330RTE133F5HP`) and **OpenPaper 7** (`DEPG0730RTE730F0HP`), alongside *Automatic*, *Photo Calibrated*, *Photo Vivid*, *Editorial Hybrid*, *Text / Crisp*, and *Poster / Atkinson*, plus an interactive **E-Ink vs. Original** comparison slider.
- **True-to-Hardware Studio & Multi-Frame Control:**
  - **Realistic Frame Simulation:** Switch live previews between **OpenPaper L** (`319×395×33 mm`, 8 official finishes incl. *Natural Maple*) and **OpenPaper 7** (`180×240 mm`, 3 solid ash wood finishes) with physical matboard proportions, cool slate panel reflectance, and glass sheen.
  - **Portrait, Landscape & Auto-Rotation:** Lossless `90°` / `270°` rotation transforms plus automatic adaptation to frame orientation sensor headers.
  - **Bilingual UI & Screens (`DE` / `EN`):** Switch dashboard copy and module rendering language simultaneously, backed by a 7-day rolling diagnostic log and one-click masked JSON config backups.

---

## Web Studio & Screenshots

All views below are rendered directly from the OpenPaper Hub Web Studio using simulated device telemetry (`http://192.168.1.100:8765`, zero real hardware credentials or personal data).

### Multi-Frame Control & Dark Mode (`OpenPaper L` + `OpenPaper 7`)

Manage portrait and landscape hardware side by side with model-accurate wood/painted bezels, per-frame battery chemistry curves (`Alkaline` vs. `NiMH`), Wi-Fi signal strength, and instant `Next Screen` / `Quick Send` triggers.

<p align="center">
  <img src="assets/screenshots/dashboard-dark-multiframe.png" alt="OpenPaper Hub Dark Mode Multi-Frame Dashboard — OpenPaper L in Matte Black Grain Portrait and OpenPaper 7 in Solid Ash Landscape" width="100%" />
</p>

### Screens Studio & Interactive Spectra-6 Comparison

Configure every plugin cleanly by category, switch between `epdoptimize` Spectra-6 color presets (*Automatic*, *Natural Photo*, *Vivid Photo*, *Text & Photo*, *Crisp Graphic*, *Poster Art*), and inspect the **E-Ink vs. Original** comparison slider before sending a single byte over Wi-Fi.

<p align="center">
  <img src="assets/screenshots/studio-preview.png" alt="OpenPaper Hub Screens Studio — Animal of the Day configuration, Spectra-6 presets, and interactive E-Ink vs Original comparison" width="100%" />
</p>

### Schedules, Multi-Module Rotation & Battery Budget

Combine priority time windows (such as weekday morning weather briefings) with multi-module playlists (`Sequential` or anti-repeat `Shuffle`), quiet hours overnight, and a visual 24-hour wakeup budget timeline.

<p align="center">
  <img src="assets/screenshots/schedules-rotation.png" alt="OpenPaper Hub Schedules & Rotation — 24-hour wakeup timeline, morning weather rule, and daytime 4-screen rotation playlist" width="100%" />
</p>

---

## Built-in Modules

OpenPaper Hub ships with **11 modular plugins** ready out of the box:

| Module | Plugin ID | Capabilities | Credentials / Keys |
| --- | --- | --- | --- |
| **Spectra-6 Calibration Card** | `testcard` | 6 native Spectra-6 ink bars, gradient strip, and live frame battery/Wi-Fi telemetry | None |
| **Photo Slideshow** | `slideshow` | Local `/media` folder libraries and/or publicly link-shared **Google Photos albums** *(experimental, user-supplied link)*, EXIF dates, museum mat, and orientation filter | Optional shared album URL |
| **Fine Art Gallery** | `artgallery` | Hand-curated borderless modern & classic exhibition collections (**Kandinsky, Mondrian, Hilma af Klint, 1960s Posters, WPA, Hasui, Haeckel, Rawpixel/StockSnap CC0**) with keyless Open Access museums (**Cleveland CC0, The Met CC0, Rijksmuseum CC0, V&A Non-Commercial**), fixed **Openverse CC0/PDM**, optional **Pexels** & **Unsplash** contemporary photography, anti-“frame-in-a-frame” filtering & 4 layouts incl. borderless full-bleed | Optional Pexels / Unsplash API Key |
| **Plex Cinema & Movie Posters** | `plex` | Live *Now Showing* stream marquee + progress bar, *Recently Added*, or library posters in *Cinema Marquee*, *Gallery Plaque*, or borderless *Pure Movie Poster (Full-Bleed)* layouts | Local `X-Plex-Token` |
| **Commute & Traffic (Maps)** | `commute` | Morning route ETA, delay alert banner, alternatives & destination weather via **Google Maps** (Routes API v2 + Static Maps live traffic) or keyless **OpenStreetMap + OSRM** | Optional Google Maps API Key |
| **Weather** | `weather` | Local forecast via Open-Meteo featuring an 18-hour temperature/precipitation curve and multi-day outlook | None |
| **Newspaper Front Page** | `newspaper` | Broadsheet editorial front page from one or more RSS/Atom feeds with lead photograph and weather box | None |
| **Calendar (iCal / ICS)** | `calendar` | Up to 4 encrypted ICS calendar feeds rendered as Agenda, Monthly Wall, or 7-Day Week view + optional German public holidays | ICS feed URLs |
| **Wikipedia Featured Article** | `wikipedia` | Daily featured encyclopedia article with lead photo, historical *"On This Day"* section, and QR link | None |
| **Animal of the Day** | `animal` | Natural history plate of 60 curated species with live Wikipedia photography, habitat facts, conservation badge & trivia | None |
| **paperlesspaper Open Integration** | `openintegration` | Runs any [paperlesspaper Open Integration](https://docs.paperlesspaper.de/) (`config.json` + `renderPage`) locally via Chromium with `postMessage` settings injection and loading markers | Manifest URL |

---

## Quick Start (Docker)

> **Important:** Make sure `PUBLIC_BASE_URL` matches a LAN IP or hostname that your OpenPaper frames can reach on port `8765` (never `localhost` or `127.0.0.1`), otherwise firmware endpoints returned in `s.json` will not be reachable from Wi-Fi.

### Option A: Docker Compose (Recommended)

Works on **any Linux host, Synology/QNAP NAS, Proxmox LXC/VM, Docker Desktop, or Portainer**:

1. Download [`docker-compose.yml`](./docker-compose.yml) (and optionally copy [`.env.example`](./.env.example) to `.env`):

```bash
mkdir -p openpaper-hub/data/config openpaper-hub/data/media
cd openpaper-hub
curl -fsSLO https://raw.githubusercontent.com/Sneakamaila/openpaper-hub/main/docker-compose.yml
```

2. Review `PUBLIC_BASE_URL` (and volume paths if your photos live elsewhere), then start the stack:

```bash
PUBLIC_BASE_URL=http://192.168.1.100:8765 docker compose up -d
```

3. Open **`http://<YOUR-HOST-IP>:8765`** in your browser.

To update later:

```bash
docker compose pull && docker compose up -d
```

### Option B: Docker CLI (`docker run`)

```bash
docker run -d \
  --name openpaper-hub \
  --restart unless-stopped \
  -p 8765:8765 \
  -e TZ=Europe/Berlin \
  -e PUBLIC_BASE_URL=http://192.168.1.100:8765 \
  -v /path/to/openpaper-hub/config:/config \
  -v /path/to/photos:/media:ro \
  ghcr.io/sneakamaila/openpaper-hub:latest
```

### Option C: Unraid (Community Applications / Compose Manager)

Dedicated Unraid files are provided in [`unraid/`](./unraid):

- **Docker Compose Manager:** Use [`unraid/docker-compose.unraid.yml`](./unraid/docker-compose.unraid.yml), which pre-configures `/mnt/user/appdata/openpaper-hub`, `/mnt/user/photo`, and native Unraid WebUI/icon labels.
- **Unraid XML Template:** Import [`unraid/openpaper-hub.xml`](./unraid/openpaper-hub.xml) directly in the Unraid Docker UI and adjust `Public Base URL` to your Unraid LAN IP.

### Option D: Building Locally (ARM64 / Raspberry Pi / Custom)

The prebuilt GHCR container image targets `linux/amd64`. On ARM64 hosts (such as Raspberry Pi or Apple Silicon) or for custom builds, uncomment `build: .` in [`docker-compose.yml`](./docker-compose.yml) after cloning the repository:

```bash
git clone https://github.com/Sneakamaila/openpaper-hub.git
cd openpaper-hub
PUBLIC_BASE_URL=http://192.168.1.100:8765 docker compose up -d --build
```

---

## Configuration

### Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `8765` | Internal HTTP server port for Web UI, REST API, and frame gateway |
| `HOST` | `0.0.0.0` | Network interface bind address inside the container |
| `TZ` | `Europe/Berlin` | IANA timezone used for schedules, quiet hours, holidays, and daily rotations |
| `CONFIG_DIR` | `/config` *(Docker)* / `./local-config` *(Dev)* | Persistent directory for SQLite DB (`data.db`), auto-generated encryption key (`.secret.key`), and caches |
| `MEDIA_DIR` | `/media` *(Docker)* / `./local-media` *(Dev)* | Local photo library directory mounted for the `slideshow` plugin |
| `PUBLIC_BASE_URL` | `http://localhost:8765` | Reachable LAN base URL advertised to frames in `s.json` and the setup guide |
| `CHROME_PATH` | `/usr/bin/chromium` *(Docker)* / auto-detected | Optional explicit path to Chromium or Google Chrome for HTML-to-E-Ink rendering |
| `APP_SECRET_KEY` | *(auto-generated)* | Optional 32-byte key string for AES-256-GCM encryption of stored tokens/ICS URLs; generated and persisted automatically in `CONFIG_DIR/.secret.key` if unset |

### Volumes

| Container Path | Mode | Purpose |
| --- | --- | --- |
| `/config` | `rw` | SQLite database, `.secret.key`, rendered BMP cache, and synced album/museum caches |
| `/media` | `ro` | Local photo folders scanned by the Photo Slideshow plugin (supports subfolders) |

---

## Connecting Your paperlesspaper Frame

> **Before first flashing:** Connect your frame via USB and back up its factory certificates (`spiffs`) in the [paperlesspaper Offline Web Flasher](https://paperlesspaper.github.io/paperlesspaper-firmware-offline/) (**Firmware -> USB Cable -> Backup Certificates**) so you can restore cloud mode at any time.

1. Open the Web Flasher in Chrome or Edge, press **Reset** once on your frame for normal boot (~30 s setup window) — or press **Reset twice within 3 seconds** to trigger Bluetooth setup immediately — click **Connect**, and flash the **Offline Firmware**.
2. Enter your **Wi-Fi credentials** in the firmware's **Device** section.
3. Configure the short gateway endpoints for Frame `1` (well within the 128-character firmware limit):
   - **Download URL:** `http://<YOUR-HOST-IP>:8765/d/1/i.bmp`
   - **Settings JSON URL:** `http://<YOUR-HOST-IP>:8765/d/1/s.json`
4. Optionally enable **HTTP Basic Auth** on the frame in **Frames -> Details**, or scan `s.json` remotely from OpenPaper Hub.

Once saved, refresh intervals, quiet hours, battery eco multipliers, rotation playlists, and active modules are managed centrally without touching the frame over Bluetooth again.

### Firmware Protocol Summary

- `GET /d/:slug/i.bmp` *(alias `/d/:slug/image.bmp`)*: Returns a `4-bit top-down BMP` matching the frame's configured dimensions and physical rotation (`960,118` bytes for `1200×1600`, `192,118` bytes for `800×480`), `ETag`, and `X-OpenPaper-Sleep-Seconds`. Responds `304 Not Modified` when `If-None-Match` matches the current render hash (still returning updated sleep duration headers).
- Ingests hardware telemetry headers when sent by firmware: `X-OpenPaper-Battery-Millivolts`, `X-OpenPaper-USB-Connected`, `X-OpenPaper-Charging`, `X-OpenPaper-WiFi-RSSI`, `X-OpenPaper-Firmware-Version`, `X-OpenPaper-Display`, `X-OpenPaper-Wakeup`, and `X-OpenPaper-Orientation`.
- `GET /d/:slug/s.json` *(alias `/d/:slug/settings.json`)*: Returns compact remote firmware configuration (`< 4 KB`) with `timeout`, `motionWakeup`, `chargerMode`, `autoRotation`, `downloadUrl`, and optional Basic Auth credentials, plus `ETag` / `304` support.

---

## Project Architecture

```text
openpaper-hub/
├── packages/
│   ├── shared/                 # Shared TypeScript types, display presets, Spectra-6 calibration, changelog, APP_VERSION
│   ├── server/                 # Fastify API + ESP32 firmware gateway + SQLite + Scheduler + Spectra-6 pipeline + 11 plugins
│   │   ├── src/
│   │   │   ├── db/             # SQLite schema, migrations, encrypted repository layer
│   │   │   ├── imaging/        # Headless Chromium renderer, Floyd/Atkinson dithering & 4-bit BMP encoder
│   │   │   ├── plugins/        # Built-in modular content plugins & registry
│   │   │   ├── routes/         # REST API (/api/*) & frame gateway (/d/:slug/*)
│   │   │   ├── scheduler/      # Battery sleep calculator, quiet hours, playlists & predictive PreRenderWorker
│   │   │   └── security/       # AES-256-GCM secrets manager & config masking
│   │   └── test/               # Vitest unit & integration test suites
│   └── web/                    # React + Tailwind CSS Studio Web UI (mobile-first, Dark/Light, DE/EN)
├── unraid/                     # Unraid Community Applications XML template & Unraid compose file
├── scripts/                    # Asset sync & icon generation helpers
├── Dockerfile                  # Multi-stage Debian Slim image with Chromium & DejaVu/Noto/Liberation fonts
└── docker-compose.yml          # Portable Docker Compose setup for general hosts
```

---

## Development & Testing

**Prerequisites:** Node.js `>= 20`, npm, and Chromium or Google Chrome available locally for live HTML rendering.

```bash
# Install dependencies across all npm workspaces
npm ci

# Run strict TypeScript typechecking across shared, server & web
npm run typecheck

# Run full Vitest unit & integration test suite
npm test

# Build shared library, server bundle & production Web UI assets
npm run build

# Start development servers
npm run dev       # Backend API + gateway on :8765 (tsx watch)
npm run dev:web   # Vite frontend dev server on :5173
```

---

## Authoring Custom Plugins

Each plugin lives in `packages/server/src/plugins/<plugin-id>/index.ts` and implements `OpenPaperPlugin<TConfig>` ([`types.ts`](./packages/server/src/plugins/types.ts)):

1. **Configuration Schema (`Zod`):** Validates and supplies defaults for plugin settings.
2. **Declarative Manifest (`PluginManifest`):** Defines fields (`text`, `secret`, `number`, `boolean`, `select`, `textarea`, `folder`) so the Web UI generates configuration forms and masks secrets automatically. Add English strings under `EN_MANIFESTS` in [`manifestI18n.ts`](./packages/server/src/plugins/manifestI18n.ts).
3. **Renderer (`render(ctx)`):** Receives target `logicalWidth`, `logicalHeight`, `orientation`, persisted `state`, `language` (`"de" | "en"`), `timezone`, and `pluginCacheDir`, returning either `{ kind: "html", html }` or `{ kind: "image", buffer }`.
4. **Registration:** Register the plugin in [`registry.ts`](./packages/server/src/plugins/registry.ts) and add its icon/short label in [`ModulesPage.tsx`](./packages/web/src/pages/ModulesPage.tsx).

---

## Security & Privacy

- **100% Local Persistence:** All frame settings, telemetry, schedules, and 7-day rolling logs remain inside your local SQLite database (`CONFIG_DIR/data.db`).
- **Encrypted Credentials:** Sensitive plugin fields (`plexToken`, `googleMapsApiKey`, ICS calendar URLs) and device Basic Auth passwords are encrypted at rest with **AES-256-GCM** using `APP_SECRET_KEY` (or the auto-generated key in `CONFIG_DIR/.secret.key`).
- **Safe Config Exports:** `/api/system/export` automatically masks all encrypted/secret values (`••••••••`) before generating downloadable JSON backups.
- **Zero Telemetry:** OpenPaper Hub phones home nowhere — external calls only occur for modules you actively enable (e.g., Open-Meteo weather, museum APIs, Wikipedia, or your configured RSS/ICS/Plex endpoints).

---

## Legal, Trademarks & Safety Disclaimer

- **No Warranty & Limitation of Liability:** OpenPaper Hub is provided **"AS IS"** without any warranty of any kind, express or implied (including fitness for a particular purpose). Use of this software—including flashing third-party firmware onto hardware devices or running autonomous Docker containers—is **entirely at your own risk**. To the fullest extent permitted by applicable law, the author and contributors shall not be liable for any direct, indirect, incidental, or consequential damages arising from the use or inability to use this software.
- **Independent Project & Trademarks:** `paperlesspaper`, `OpenPaper L`, `OpenPaper 7`, `E Ink`, `Plex`, `Google`, `Google Maps`, `Google Photos`, `Wikipedia`, `Unraid`, and all museum names are trademarks of their respective owners. Mentioning them implies no endorsement, partnership, or official support.
- **Battery & Hardware Safety:** Always observe the hardware manufacturer's electrical and battery safety guidelines. Never charge non-rechargeable Alkaline cells or incompatible batteries (`s.json` intentionally serves `chargerMode: false`). You remain solely responsible for safe hardware operation and power management.
- **User Responsibility for Third-Party Content, APIs & Experimental Features:**
  - Self-hosted plugins access external URLs, RSS/Atom feeds, ICS calendars, media servers, and third-party APIs configured solely by you on your own hardware. You are solely responsible for complying with applicable copyrights, licensing terms, and third-party Terms of Service.
  - **Google Photos Shared-Link Sync *(Experimental)*:** Uses a local headless browser session rather than an official Google Photos Library API and may stop working or violate Google's Terms of Service depending on upstream changes. Only use it on your own responsibility with albums you are authorized to display.
  - **Museum, Art & Encyclopedia Attributions:** Curated modern/classic exhibitions use public-domain & CC0 works from Wikimedia Commons, Rawpixel, and StockSnap; works from The Met, Cleveland Museum of Art (CMA), and Rijksmuseum designate CC0 Public Domain; Openverse items are filtered to CC0 / Public Domain Mark; Victoria and Albert Museum works retain V&A copyright notices (`© Victoria and Albert Museum, London`) and non-commercial terms; optional Pexels and Unsplash photos require compliance with their respective licenses and attribution terms; Wikipedia summaries and extracts are governed by **CC BY-SA 4.0**.
- **Third-Party Open-Source Notices:** Complete license notices for bundled npm packages (including `sharp` / `libvips` under LGPL-3.0-or-later), container OS packages (`Chromium`, fonts), and external APIs are documented in [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).

---

## License

Licensed under the [**PolyForm Noncommercial License 1.0.0**](./LICENSE) (`PolyForm-Noncommercial-1.0.0`).

OpenPaper Hub is free to use, modify, and share for **personal, hobby, educational, and other noncommercial purposes**. **Selling, reselling, or any commercial use** of this software or derivative works is prohibited without explicit written permission from the copyright holder.

```text
Required Notice: Copyright (c) 2026 Sneakamaila — OpenPaper Hub (https://github.com/Sneakamaila/openpaper-hub)
```

*Built for **paperlesspaper** OpenPaper hardware — independent community project, not affiliated with or endorsed by paperlesspaper.*
