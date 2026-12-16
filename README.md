# OpenPaper Hub

Modulare, batterie-optimierte Steuerzentrale mit Web-GUI für **paperlesspaper Open Paper L** (`13,3"`, `1200×1600`) und **Open Paper 7** (`7,3"`, `800×480`) mit der offiziellen [Offline-Firmware](https://github.com/paperlesspaper/paperlesspaper-firmware-offline) — maßgeschneidert für **Unraid Docker**.

## Highlights

- **100 % Batterie-First Architektur:**
  - **Prädiktives Pre-Rendering:** Motive werden rechtzeitig im Hintergrund fertig als `4-Bit-BMP` gerendert, sodass der ESP32 in < 50 ms bedient wird (kein 10s-Timeout-Risiko, minimale WLAN-Wachzeit).
  - **`HTTP 304 Not Modified` + dynamisches `X-OpenPaper-Sleep-Seconds`:** Unveränderte Motive sparen Download, Flash-Schreibvorgänge und den Display-Refresh.
  - **Nachtruhe & Eco-Modus:** Kein unnötiges Aufwachen in der Nacht; automatische Intervallstreckung unterhalb einer konfigurierbaren Akkuspannung (NiMH / Alkaline Kennlinien).
  - **Live-Telemetrie:** Erfasst Spannung (mV), WLAN-RSSI, Firmware-Version, Wakeup-Grund und Orientierungssensor bei jedem Abruf.
- **Native Spectra-6 Farb- & Dithering-Pipeline:**
  - Exaktes **4-Bit top-down BMP** für den Fast-Path der Offline-Firmware (kein verlustbehaftetes Nachdithern auf dem ESP32).
  - Kalibriertes Spectra-6 Profil (`new.json` von paperlesspaper) + wählbare Presets (*Foto Kalibriert*, *Foto Kräftig*, *Editorial Hybrid* mit geschützten Akzentfarben, *Text/Grafik ohne Dithering*, *Poster/Atkinson*).
  - Realistische **E-Ink-Simulation** inklusive **Split-Vergleich (Original vs. E-Ink)** in der Web-GUI.
- **Multi-Device & Hoch-/Querformat:**
  - Verwaltet beliebig viele Rahmen über kurze Slugs (`/d/1/i.bmp`, `/d/2/i.bmp`).
  - Native Unterstützung für **Hochformat** (`1200×1600`), **Querformat** (`1600×1200` inkl. verlustfreier 90°/270°-BMP-Drehung) oder automatische Sensor-Umschaltung.
- **Modulares Plugin-System (7 Module aktiv):**
  - **Spectra-6 Kalibrierungskarte** (`testcard`): Hochkontrastige Willkommenskarte mit 6-Farb-Testbars und Live-Status.
  - **Bilder-Slideshow** (`slideshow`): Lokaler Unraid-Share (`/media`) **und/oder** öffentlich geteilte **Google-Fotos-Alben** (Hintergrund-Sync via Headless Chromium), Museums-Passepartout, EXIF-Datum & Ausrichtungsfilter.
  - **Wetter · DWD / Open-Meteo** (`weather`): Lokalvorhersage ohne API-Key mit 18-Stunden-Temperatur-/Regenkurve & 5-Tage-Ausblick.
  - **Zeitung · Erste Seite** (`newspaper`): Broadsheet-Titelseite aus beliebigen RSS/Atom-Feeds inkl. Titelbild & Wetter-Ecke.
  - **Kalender · iCal / ICS** (`calendar`): Bis zu 4 verschlüsselte ICS-Kalender in Agenda-, Monats- oder Wochenansicht inkl. deutscher Feiertage.
  - **Wikipedia Artikel des Tages** (`wikipedia`): Täglicher Featured-Artikel mit Artikelbild, „Was geschah heute?“ und QR-Code.
  - **Tier des Tages** (`animal`): 60 kuratierte Tierarten im „Brehms Tierleben“-Stil mit Wikipedia-Foto, Steckbrief, IUCN-Status & Fun Fact.
  - *Geplant für Meilenstein 3:* Plex (Now Playing & Mediathek-Poster), Google Maps Arbeitsweg.

---

## Unraid Deployment (Docker Compose Manager)

1. Lege unter `/mnt/user/appdata/openpaper-hub` den Config-Ordner an (wird beim Start automatisch befüllt).
2. Nutze die mitgelieferte [`docker-compose.yml`](./docker-compose.yml) im Unraid **Compose Manager** oder die Vorlage [`unraid/openpaper-hub.xml`](./unraid/openpaper-hub.xml):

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

Danach erreichst du die Web-GUI unter `http://192.168.178.47:8765`.

---

## Open Paper L einrichten (Offline-Firmware)

> **Wichtig vor dem Flashen:** Sichere zuerst per USB-Kabel in der [paperlesspaper Offline Web-UI](https://paperlesspaper.github.io/paperlesspaper-firmware-offline/) unter **Firmware → USB-Kabel → Zertifikate sichern** deine Geräte-Zertifikate (`spiffs`), falls du später jemals wieder zur Hersteller-Cloud zurückkehren möchtest.

1. Flashe die **Offline-Firmware** über die Web-UI (Reset-Taste 1× drücken → Verbinden → Firmware flashen).
2. Verbinde dein WLAN unter **Gerät**.
3. Trage folgende URLs für Gerät `1` ein (beide deutlich unter dem Firmware-Limit von 128 Zeichen):
   - **Download-URL:** `http://192.168.178.47:8765/d/1/i.bmp`
   - **Settings-JSON-URL:** `http://192.168.178.47:8765/d/1/s.json`
4. Speichern – fertig! Ab sofort steuerst du Zeitpläne, Intervalle, Nachtruhe und Motive komplett in OpenPaper Hub.

---

## Entwicklung & Tests

```bash
npm install
npm run typecheck
npm test
npm run build
npm run dev
```

### Neue Module entwickeln

Jedes Plugin liegt in `packages/server/src/plugins/<plugin-id>/index.ts`, exportiert ein `OpenPaperPlugin<TConfig>` Objekt mit `manifest` (deklaratives `fields`-Schema für automatische GUI-Formulare), `configSchema` (Zod) und `render(ctx)` (`kind: "html"` oder `kind: "image"`), und wird in `packages/server/src/plugins/registry.ts` registriert.
