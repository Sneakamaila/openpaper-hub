# OpenPaper Hub

Modular, battery-first Unraid Docker control hub with a studio Web UI for **paperlesspaper OpenPaper L** (`13.3"`, `1200×1600`) and **OpenPaper 7** (`7.3"`, `800×480`) running the official [Offline Firmware](https://github.com/paperlesspaper/paperlesspaper-firmware-offline).

## Highlights

- **100% Battery-First Architecture:**
  - **Predictive Pre-Rendering:** Renders upcoming artwork into native `4-bit BMP` ahead of scheduled device wakeups so the ESP32 is served in under 50 ms (eliminating 10 s fetch timeouts and minimizing Wi-Fi radio awake time).
  - **`HTTP 304 Not Modified` + Dynamic `X-OpenPaper-Sleep-Seconds`:** Unchanged screens skip BMP downloads, SPI flash writes, and full E-Ink panel refreshes.
  - **Quiet Hours & Eco Mode:** Skips overnight wakeups completely and automatically stretches sleep intervals when battery voltage falls below a configurable NiMH / Alkaline threshold.
  - **Multi-Module Playlist Rotation:** Rotate any number of enabled modules automatically on each wakeup (e.g., hourly) either sequentially or via anti-repeat shuffle, with predictive pre-rendering ahead of scheduled wakeups and instant "Next Module" controls.
  - **Live Telemetry & 7-Day Rolling System Log:** Tracks battery voltage (mV), Wi-Fi RSSI, firmware version, wakeup reason, orientation sensor state, and continuous 7-day diagnostic logs (info/warnings/errors) inside **System & Setup**.
- **True-to-Life paperlesspaper Frame Preview & Bilingual UI:**
  - **Authentic Frame Hardware Finishes:** Select and preview all official paperlesspaper solid wood and painted finishes (**OpenPaper L**: 8 finishes incl. Solid Ash, Matte Black Grain, White, Wenge, Mint Green, Bright Red, Gray, Solid Oak; **OpenPaper 7**: 3 ash wood finishes) with accurate proportions, white matboard passepartout, and UV70 glass sheen.
  - **Bilingual Dashboard & Module Output (`DE` / `EN`):** Switch seamlessly between German and English across both the Web UI and all rendered E-Ink module screens.
  - **In-App Changelog:** Displays a clear, user-friendly summary of the latest 3 updates directly in **System & Setup**.
- **Native Spectra-6 Color & Dithering Pipeline:**
  - Exact **4-bit top-down BMP** fast-path output compatible with the offline firmware (no lossy re-dithering on the ESP32).
  - Calibrated Spectra-6 ink profile (`new.json`) plus selectable presets (*Photo Calibrated*, *Photo Vivid*, *Editorial Hybrid* with pure accent color protection, *Text / Crisp*, *Poster / Atkinson*) and an interactive **E-Ink vs. Original** split slider.
- **Multi-Device & Portrait/Landscape Orientation:**
  - Manage multiple paperlesspaper frames via compact short slugs (`/d/1/i.bmp`, `/d/2/i.bmp`).
  - Supports **Portrait**, **Landscape** (with lossless 90°/270° clockwise pixel rotation into physical BMP coordinates), and automatic orientation-sensor switching.
- **Modular Plugin System (10 Active Modules):**
  - **Spectra-6 Calibration Card** (`testcard`): High-contrast welcome card with 6 solid ink color bars and live frame telemetry.
  - **Photo Slideshow** (`slideshow`): Local Unraid share (`/media`) and/or publicly link-shared **Google Photos albums** synced in background via Headless Chromium, with museum mat framing, EXIF dates, and orientation filtering.
  - **Fine Art Gallery · CC0 Museums** (`artgallery`): Zero-API-key Open Access museum gallery querying **The Metropolitan Museum of Art (NY)**, **Rijksmuseum (Amsterdam)**, and **Victoria and Albert Museum (London)** — with style presets, artist & keyword search, epoch & medium filters, Portrait/Landscape frame matching, daily or anti-repeat rotation, and museum plaque, full-frame, or catalog card layouts with QR links.
  - **Plex Cinema & Movie Posters** (`plex`): Connects to your local Plex Media Server to showcase live **Now Showing** playback streams with progress bars, or rotates through recently added and library movie/series posters.
  - **Commute & Traffic** (`commute`): Morning commute card with travel time, ETA, live traffic status banner, route map, alternatives, and destination weather — supports **Google Maps (Routes API v2 + Maps Static API)** or zero-key **OpenStreetMap + OSRM** routing.
  - **Weather** (`weather`): Keyless Open-Meteo local forecast featuring an 18-hour temperature/rain curve and multi-day outlook.
  - **Newspaper Front Page** (`newspaper`): Classic broadsheet front page built from any RSS/Atom feeds with lead article photo and top-right weather box.
  - **Calendar · iCal / ICS** (`calendar`): Up to 4 encrypted ICS calendar feeds in Agenda, Monthly Wall, or Weekly views with optional German public holidays.
  - **Wikipedia Featured Article** (`wikipedia`): Daily featured Wikipedia encyclopedia page with photo, "On This Day" history, and article QR code (follows system language or explicit DE/EN override).
  - **Animal of the Day** (`animal`): Museum-style natural history plate featuring 60 curated species with live Wikipedia photography, habitat facts, conservation status badge, and "Did You Know?" box.
- **Studio Preview & Backup Comfort:**
  - Switch live previews inside **Screens & Studio** directly between **OpenPaper L** (`13.3"`) and **OpenPaper 7** (`7.3"`) in both Portrait and Landscape orientations.
  - Export your complete devices, modules, and schedule configuration as a masked JSON backup inside **System & Setup** (`/api/system/export`).

---

## Unraid Deployment (Docker / Compose Manager)

1. Create `/mnt/user/appdata/openpaper-hub` for persistent SQLite data, encryption keys, and render caches (populated automatically on first start).
2. Deploy via Unraid's **Docker Compose Manager** with [`docker-compose.yml`](./docker-compose.yml) or import the Community Applications XML template [`unraid/openpaper-hub.xml`](./unraid/openpaper-hub.xml):

```yaml
services:
  openpaper-hub:
    image: ghcr.io/sneakamaila/openpaper-hub:latest
    container_name: openpaper-hub
    restart: unless-stopped
    ports:
      - "8765:8765"
    environment:
      TZ: Europe/Berlin
      PORT: 8765
      CONFIG_DIR: /config
      MEDIA_DIR: /media
      PUBLIC_BASE_URL: http://192.168.178.47:8765
    volumes:
      - /mnt/user/appdata/openpaper-hub:/config
      - /mnt/user/photo:/media:ro
```

Then open `http://192.168.178.47:8765` in your browser.

---

## Connecting Your paperlesspaper Frame (Offline Firmware)

> **Important before flashing:** Back up your frame's factory device certificates (`spiffs`) via USB cable inside the [paperlesspaper Offline Web Flasher](https://paperlesspaper.github.io/paperlesspaper-firmware-offline/) (**Firmware -> USB Cable -> Backup Certificates**) in case you ever wish to restore manufacturer cloud mode.

1. Flash the **Offline Firmware** using the web flasher (press Reset once -> Connect -> Flash Offline Firmware).
2. Configure your Wi-Fi credentials under **Device**.
3. Enter the short gateway endpoints for device `1` (both well within firmware's 128-character limit):
   - **Download URL:** `http://192.168.178.47:8765/d/1/i.bmp`
   - **Settings JSON URL:** `http://192.168.178.47:8765/d/1/s.json`
4. Save — schedules, intervals, quiet hours, and modules are now controlled 100% locally in OpenPaper Hub without needing Bluetooth.

---

## Development & Tests

```bash
npm install
npm run typecheck
npm test
npm run build
npm run dev
```

### Adding New Plugins

Each plugin lives under `packages/server/src/plugins/<plugin-id>/index.ts`, exports an `OpenPaperPlugin<TConfig>` object with a declarative `manifest.fields` schema (for automatic form generation in the Web UI), a Zod `configSchema`, and a bilingual `render(ctx)` returning `{ kind: "html" }` or `{ kind: "image" }`, registered in `packages/server/src/plugins/registry.ts`.
