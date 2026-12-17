# Third-Party Licenses & Notices

OpenPaper Hub incorporates or links to open-source libraries, container system packages, fonts, and external public APIs. Each component remains subject to its own respective license terms.

---

## 1. Core Application Dependencies (npm)

### LGPL-3.0-or-Later Dynamically Linked Components

- **`sharp` & `@img/sharp-libvips-*`**
  - `sharp` is licensed under **Apache-2.0**.
  - Prebuilt `libvips` native binaries (`@img/sharp-libvips-*`) are licensed under **LGPL-3.0-or-later** and **Apache-2.0**.
  - Dynamically linked at runtime as unmodified shared binaries provided by the upstream `@img/sharp-libvips` distribution. Corresponding upstream source code and build recipes are maintained at <https://github.com/lovell/sharp-libvips> and <https://www.libvips.org/>. Users may replace or relink compatible `libvips` shared libraries at any time.

### Permissively Licensed Runtime Packages

- **`fastify`**, **`@fastify/cors`**, **`@fastify/static`** — MIT License
- **`better-sqlite3`** — MIT License
- **`playwright-core`** — Apache-2.0 License
- **`zod`** — MIT License
- **`sharp`** — Apache-2.0 License
- **`node-ical`** — Apache-2.0 License
- **`qrcode`** — MIT License
- **`exifr`** — MIT License
- **`react`**, **`react-dom`** — MIT License
- **`lucide-react`** — ISC License

### Spectra-6 Imaging Inspiration & Hardware Calibration Reference

- **[`paperlesspaper/epdoptimize`](https://github.com/paperlesspaper/epdoptimize) (`v1.4.2`)** — **Apache-2.0 License**
  - OpenPaper Hub's pure-TypeScript Spectra-6 quantization engine adopts core algorithmic techniques documented and implemented in `epdoptimize` (convex-hull gamut projection, signed floating-point error propagation, CIELAB / Chroma perceptual distance metrics, `Sierra-3` / `Blue Noise 64×64` kernels, S-curve + LAB dynamic-range preprocessing, and spatial text/graphics preservation) without native Cairo dependencies, alongside published Spyder Checkr 24 DKE panel measurements (`DEPG1330RTE133F5HP` for OpenPaper L and `DEPG0730RTE730F0HP` for OpenPaper 7) and the Open Integration `config.json` / `postMessage` protocol from <https://docs.paperlesspaper.de/>.

Full dependency metadata is pinned in [`package-lock.json`](./package-lock.json).

---

## 2. Container Image Packages (Debian Bookworm Slim)

The distributed Docker image (`node:22-bookworm-slim` base) installs standard Debian repository packages whose individual copyright notices and license texts live inside `/usr/share/doc/*/copyright` inside the container:

- **`chromium`** — BSD-3-Clause and multiple open-source components (Chromium Authors)
- **`fonts-noto-core`** — SIL Open Font License 1.1 (`OFL-1.1`)
- **`fonts-dejavu-core`** — Bitstream Vera / Arev / Public Domain Font License
- **`fonts-liberation`** — SIL Open Font License 1.1 (`OFL-1.1`)
- **`curl`** — curl / MIT-style License
- **`tzdata`** — Public Domain

---

## 3. External Data Sources, Artwork & APIs

External integrations are self-configured or opt-in at runtime by the host operator. Users are responsible for complying with each provider's current terms and attribution requirements:

- **Curated Public-Domain Exhibitions (Wikimedia Commons / Wikipedia / Rawpixel / StockSnap)** — Curated open-access artwork catalogs resolved via official Wikimedia `Special:FilePath` / REST summary endpoints and Rawpixel/StockSnap CC0 collections under Public Domain / **CC0 1.0**.
- **The Metropolitan Museum of Art (Open Access API)** — Public-domain artworks designated **CC0 1.0** where `isPublicDomain === true`. Museum records & links: <https://www.metmuseum.org/>.
- **Cleveland Museum of Art (Open Access API)** — High-resolution public-domain artworks designated **CC0 1.0** (`share_license_status === "CC0"`): <https://openaccess-api.clevelandart.org/>.
- **Openverse (Rawpixel & StockSnap Collections)** — Public-domain art and photography filtered strictly to **CC0 1.0** and **Public Domain Mark 1.0** (`license=cc0,pdm`): <https://api.openverse.org/>.
- **Pexels API (Optional API Key)** — Contemporary photography governed by the Pexels License (<https://www.pexels.com/license/>) when the user supplies an API Key.
- **Unsplash API (Optional Access Key)** — Contemporary photography governed by the Unsplash License (<https://unsplash.com/license>) when the user supplies an Access Key. Source links carry referral attribution (`utm_source=openpaper_hub`).
- **Rijksmuseum Amsterdam (Linked Art API)** — Public-domain collection metadata and imagery made available under **CC0 1.0**: <https://data.rijksmuseum.nl/>.
- **Victoria and Albert Museum (Collection API v2)** — Museum imagery & records are **not CC0**; copyright notices (such as `© Victoria and Albert Museum, London`) and **non-commercial terms** remain with the museum (<https://collections.vam.ac.uk/>). OpenPaper Hub preserves and displays this copyright notice on rendered plates.
- **Wikipedia / Wikimedia REST API** — Article summaries and historical extracts are licensed under **CC BY-SA 4.0** (<https://creativecommons.org/licenses/by-sa/4.0/>). Rendered screens display Wikipedia source and `CC BY-SA 4.0` attribution.
- **Open-Meteo Weather API** — Free non-commercial API use under **CC BY 4.0** (<https://open-meteo.com/>).
- **OpenStreetMap / OSRM / CARTO** — Map data `© OpenStreetMap contributors` (**ODbL**); CARTO basemap tiles (`© CARTO`, **CC BY**).
- **Google Maps Platform (Optional API Key)** — Subject to Google Maps Platform Terms of Service (<https://cloud.google.com/maps-platform/terms>) and user-supplied API billing.
- **Google Photos Shared Links (Experimental)** — Unofficial local browser-based sync of user-supplied album links. Users remain solely responsible for respecting Google's Terms of Service and copyright of displayed photographs.

---

## 4. Trademarks

`paperlesspaper`, `OpenPaper L`, `OpenPaper 7`, `E Ink`, `Plex`, `Google`, `Google Maps`, `Google Photos`, `Wikipedia`, `The Metropolitan Museum of Art`, `Cleveland Museum of Art`, `Rijksmuseum`, `Victoria and Albert Museum`, `Openverse`, `Pexels`, `Unsplash`, `Unraid`, and `Docker` are trademarks or registered trademarks of their respective owners. OpenPaper Hub is an independent community project and is not affiliated with, sponsored by, or endorsed by any trademark holder listed above.
