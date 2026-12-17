import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import type { AppLanguage } from "@openpaper/shared";
import { cachedPluginData, fetchJsonWithTimeout, USER_AGENT } from "../utils/httpCache.js";
import { fetchImageAsDataUri } from "../utils/imageEmbed.js";

export type CommuteTravelMode = "DRIVE" | "BICYCLE" | "TRANSIT" | "WALK";
export type TrafficSeverity = "free" | "moderate" | "heavy" | "unknown";

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface RouteSummary {
  summary: string;
  distanceMeters: number;
  durationSeconds: number;
  staticDurationSeconds: number | null;
  delaySeconds: number;
  encodedPolyline: string;
  startLatLng: LatLngPoint;
  endLatLng: LatLngPoint;
}

export interface CommuteResult {
  provider: "google" | "osm";
  primary: RouteSummary;
  alternatives: RouteSummary[];
  severity: TrafficSeverity;
  mapImageDataUri: string | null;
  mapAttribution: string;
  fetchedAtIso: string;
  warning?: string;
}

export const GOOGLE_MAPS_SOLUTION_ID = "gmp_git_agentskills_v1";
export const GOOGLE_ROUTES_ENDPOINT = "https://routes.googleapis.com/directions/v2:computeRoutes";
export const GOOGLE_STATIC_MAP_ENDPOINT = "https://maps.googleapis.com/maps/api/staticmap";
export const GOOGLE_ROUTES_FIELD_MASK =
  "routes.duration,routes.staticDuration,routes.distanceMeters,routes.description,routes.polyline.encodedPolyline,routes.legs.startLocation,routes.legs.endLocation";

const LATCH_TTL_MS = 5 * 60 * 1000;
const DEDUPE_TTL_MS = 60 * 1000;

interface LatchEntry {
  status: number;
  message: string;
  expiresAt: number;
}

interface DedupeEntry {
  result: Omit<CommuteResult, "mapImageDataUri" | "fetchedAtIso" | "warning"> & {
    warning?: string;
  };
  expiresAt: number;
}

const googleFailureLatch = new Map<string, LatchEntry>();
const googleRoutesDedupe = new Map<string, DedupeEntry>();

export function clearGoogleRoutesLatchForTests(): void {
  googleFailureLatch.clear();
  googleRoutesDedupe.clear();
}

export function decodePolyline(encoded: string): LatLngPoint[] {
  if (!encoded) return [];
  const points: LatLngPoint[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    if (index >= encoded.length) break;
    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }

  return points;
}

function encodeSignedNumber(num: number): string {
  let sgn = num << 1;
  if (num < 0) sgn = ~sgn;
  let out = "";
  while (sgn >= 0x20) {
    out += String.fromCharCode((0x20 | (sgn & 0x1f)) + 63);
    sgn >>= 5;
  }
  out += String.fromCharCode(sgn + 63);
  return out;
}

export function encodePolyline(points: LatLngPoint[]): string {
  let prevLat = 0;
  let prevLng = 0;
  let out = "";
  for (const p of points) {
    const iLat = Math.round(p.lat * 1e5);
    const iLng = Math.round(p.lng * 1e5);
    out += encodeSignedNumber(iLat - prevLat);
    out += encodeSignedNumber(iLng - prevLng);
    prevLat = iLat;
    prevLng = iLng;
  }
  return out;
}

function downsampleEncodedPolyline(encoded: string, maxPoints = 95): string {
  if (!encoded || encoded.length <= 900) return encoded;
  const pts = decodePolyline(encoded);
  if (pts.length <= maxPoints) return encoded;
  const sampled: LatLngPoint[] = [pts[0]!];
  const step = (pts.length - 1) / (maxPoints - 1);
  for (let i = 1; i < maxPoints - 1; i++) {
    sampled.push(pts[Math.round(i * step)]!);
  }
  sampled.push(pts[pts.length - 1]!);
  return encodePolyline(sampled);
}

export function parseGoogleDurationSec(durationStr?: string): number {
  if (!durationStr) return 0;
  const match = /^([0-9]+(?:\.[0-9]+)?)s$/i.exec(durationStr.trim());
  if (!match) return 0;
  return Math.max(0, Math.round(Number(match[1])));
}

export function classifyTrafficSeverity(
  durationSec: number,
  staticDurationSec: number | null,
  hasLiveTraffic: boolean
): TrafficSeverity {
  if (!hasLiveTraffic || staticDurationSec === null || staticDurationSec <= 0) {
    return "unknown";
  }
  const delaySec = Math.max(0, durationSec - staticDurationSec);
  const ratio = delaySec / staticDurationSec;
  if (delaySec >= 600 || ratio >= 0.3) return "heavy";
  if (delaySec >= 180 || ratio >= 0.12) return "moderate";
  return "free";
}

function makeGoogleRequestKey(params: {
  apiKey: string;
  origin: string;
  destination: string;
  travelMode: CommuteTravelMode;
  lang: AppLanguage;
}): string {
  return crypto
    .createHash("sha256")
    .update(
      `${params.apiKey.trim()}|${params.origin.trim().toLowerCase()}|${params.destination
        .trim()
        .toLowerCase()}|${params.travelMode}|${params.lang}`
    )
    .digest("hex");
}

export function buildGoogleRoutesRequest(params: {
  origin: string;
  destination: string;
  travelMode: CommuteTravelMode;
  apiKey: string;
  lang: AppLanguage;
}): {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
} {
  const body: Record<string, unknown> = {
    origin: { address: params.origin.trim() },
    destination: { address: params.destination.trim() },
    travelMode: params.travelMode,
    computeAlternativeRoutes: true,
    languageCode: params.lang === "en" ? "en-US" : "de-DE",
    units: "METRIC",
  };
  // Google Routes API forbids routingPreference on non-DRIVE travel modes
  if (params.travelMode === "DRIVE") {
    body.routingPreference = "TRAFFIC_AWARE";
  }

  return {
    url: GOOGLE_ROUTES_ENDPOINT,
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": params.apiKey.trim(),
      "X-Goog-FieldMask": GOOGLE_ROUTES_FIELD_MASK,
      "X-Goog-Maps-Solution-ID": GOOGLE_MAPS_SOLUTION_ID,
    },
    body,
  };
}

export function buildGoogleStaticMapUrl(params: {
  apiKey: string;
  primary: RouteSummary;
  alternatives: RouteSummary[];
  severity: TrafficSeverity;
  width: number;
  height: number;
  lang: AppLanguage;
}): string {
  const url = new URL(GOOGLE_STATIC_MAP_ENDPOINT);
  // Request logical half size with scale=2 so labels stay sharp on high-res Spectra-6 canvas (max 640 per side)
  const reqW = Math.min(640, Math.max(240, Math.round(params.width / 2)));
  const reqH = Math.min(640, Math.max(180, Math.round(params.height / 2)));

  url.searchParams.set("size", `${reqW}x${reqH}`);
  url.searchParams.set("scale", "2");
  url.searchParams.set("maptype", "roadmap");
  url.searchParams.set("language", params.lang === "en" ? "en" : "de");
  url.searchParams.set("key", params.apiKey.trim());
  url.searchParams.set("solution_id", GOOGLE_MAPS_SOLUTION_ID);

  // Clean high-contrast E-Ink styling: hide noisy POI pins & simplify transit clutter
  url.searchParams.append("style", "feature:poi|visibility:off");
  url.searchParams.append("style", "feature:transit|visibility:simplified");
  url.searchParams.append("style", "feature:road.highway|element:geometry.stroke|color:0x000000");

  const start = params.primary.startLatLng;
  const end = params.primary.endLatLng;
  url.searchParams.append("markers", `color:blue|label:A|${start.lat.toFixed(5)},${start.lng.toFixed(5)}`);
  url.searchParams.append("markers", `color:red|label:B|${end.lat.toFixed(5)},${end.lng.toFixed(5)}`);

  if (params.alternatives[0]?.encodedPolyline) {
    const altEnc = downsampleEncodedPolyline(params.alternatives[0].encodedPolyline, 65);
    url.searchParams.append("path", `weight:3|color:0x444444AA|enc:${altEnc}`);
  }

  if (params.primary.encodedPolyline) {
    const primaryEnc = downsampleEncodedPolyline(params.primary.encodedPolyline, 95);
    const routeColor =
      params.severity === "heavy"
        ? "0xFF0000FF"
        : params.severity === "moderate"
          ? "0xCC8800FF"
          : "0x0000FFFF";
    url.searchParams.append("path", `weight:6|color:${routeColor}|enc:${primaryEnc}`);
  }

  return url.toString();
}

interface GoogleComputeRoutesResponse {
  routes?: Array<{
    duration?: string;
    staticDuration?: string;
    distanceMeters?: number;
    description?: string;
    polyline?: { encodedPolyline?: string };
    legs?: Array<{
      startLocation?: { latLng?: { latitude?: number; longitude?: number } };
      endLocation?: { latLng?: { latitude?: number; longitude?: number } };
    }>;
  }>;
  error?: { message?: string; status?: string };
}

export async function fetchGoogleCommute(params: {
  origin: string;
  destination: string;
  travelMode: CommuteTravelMode;
  apiKey: string;
  lang: AppLanguage;
  mapWidth: number;
  mapHeight: number;
  cacheRoot: string;
}): Promise<CommuteResult> {
  const reqKey = makeGoogleRequestKey(params);
  const now = Date.now();

  const latched = googleFailureLatch.get(reqKey);
  if (latched && latched.expiresAt > now) {
    throw new Error(latched.message);
  }
  if (latched && latched.expiresAt <= now) {
    googleFailureLatch.delete(reqKey);
  }

  let routeData: DedupeEntry["result"] | null = null;
  const cached = googleRoutesDedupe.get(reqKey);
  if (cached && cached.expiresAt > now) {
    routeData = cached.result;
  }

  if (!routeData) {
    const reqSpec = buildGoogleRoutesRequest(params);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    let res: Response;
    try {
      res = await fetch(reqSpec.url, {
        method: "POST",
        signal: controller.signal,
        headers: reqSpec.headers,
        body: JSON.stringify(reqSpec.body),
      });
    } finally {
      clearTimeout(timer);
    }

    const payload = (await res.json().catch(() => ({}))) as GoogleComputeRoutesResponse;

    if (!res.ok) {
      const apiMsg = payload?.error?.message || `HTTP ${res.status}`;
      const fullErr = `Google Routes API (${res.status}): ${apiMsg}`;
      // Mandatory guardrail: latch 429 / 403 / 400 and never auto-retry
      if (res.status === 429 || res.status === 403 || res.status === 400) {
        googleFailureLatch.set(reqKey, {
          status: res.status,
          message: fullErr,
          expiresAt: Date.now() + LATCH_TTL_MS,
        });
      }
      throw new Error(fullErr);
    }

    const rawRoutes = Array.isArray(payload.routes) ? payload.routes : [];
    if (rawRoutes.length === 0) {
      throw new Error(
        params.lang === "en"
          ? "No route found between origin and destination."
          : "Keine Route zwischen Start und Ziel gefunden."
      );
    }

    const mapRoute = (r: NonNullable<GoogleComputeRoutesResponse["routes"]>[number]): RouteSummary => {
      const dur = parseGoogleDurationSec(r.duration);
      const staticDur = r.staticDuration ? parseGoogleDurationSec(r.staticDuration) : null;
      const leg0 = r.legs?.[0];
      const legLast = r.legs?.[r.legs.length - 1];
      const polyPts = decodePolyline(r.polyline?.encodedPolyline ?? "");
      const startLatLng: LatLngPoint = {
        lat: leg0?.startLocation?.latLng?.latitude ?? polyPts[0]?.lat ?? 52.52,
        lng: leg0?.startLocation?.latLng?.longitude ?? polyPts[0]?.lng ?? 13.4,
      };
      const endLatLng: LatLngPoint = {
        lat:
          legLast?.endLocation?.latLng?.latitude ??
          polyPts[polyPts.length - 1]?.lat ??
          startLatLng.lat,
        lng:
          legLast?.endLocation?.latLng?.longitude ??
          polyPts[polyPts.length - 1]?.lng ??
          startLatLng.lng,
      };
      return {
        summary: r.description?.trim() || (params.lang === "en" ? "Primary Route" : "Hauptroute"),
        distanceMeters: Math.max(0, r.distanceMeters ?? 0),
        durationSeconds: dur,
        staticDurationSeconds: staticDur,
        delaySeconds: staticDur !== null ? Math.max(0, dur - staticDur) : 0,
        encodedPolyline: r.polyline?.encodedPolyline ?? "",
        startLatLng,
        endLatLng,
      };
    };

    const primary = mapRoute(rawRoutes[0]!);
    const alternatives = rawRoutes.slice(1, 3).map(mapRoute);
    const severity = classifyTrafficSeverity(
      primary.durationSeconds,
      primary.staticDurationSeconds,
      params.travelMode === "DRIVE"
    );

    routeData = {
      provider: "google",
      primary,
      alternatives,
      severity,
      mapAttribution: "Map & Traffic © Google",
    };
    googleRoutesDedupe.set(reqKey, {
      result: routeData,
      expiresAt: Date.now() + DEDUPE_TTL_MS,
    });
  }

  // Fetch Static Map strictly without disk caching (ToS compliance)
  const staticMapUrl = buildGoogleStaticMapUrl({
    apiKey: params.apiKey,
    primary: routeData.primary,
    alternatives: routeData.alternatives,
    severity: routeData.severity,
    width: params.mapWidth,
    height: params.mapHeight,
    lang: params.lang,
  });

  const mapImageDataUri = await fetchImageAsDataUri(staticMapUrl, {
    maxWidth: params.mapWidth,
    maxHeight: params.mapHeight,
    cacheRoot: params.cacheRoot,
    bypassDiskCache: true,
    format: "png",
    autoEnhance: false,
    timeoutMs: 10_000,
  });

  return {
    ...routeData,
    mapImageDataUri,
    fetchedAtIso: new Date().toISOString(),
    warning: !mapImageDataUri
      ? params.lang === "en"
        ? "Maps Static API could not load map tile (check if Maps Static API is enabled on your API key)."
        : "Kartenbild konnte nicht geladen werden (prüfe, ob ‚Maps Static API‘ für deinen Key aktiviert ist)."
      : undefined,
  };
}

// ============================================================================
// Zero-Key OpenStreetMap + OSRM Route & Map Tile Engine
// ============================================================================

async function geocodeNominatim(address: string, cacheRoot: string): Promise<LatLngPoint> {
  const key = `nominatim-${address.trim().toLowerCase()}`;
  const { data } = await cachedPluginData<LatLngPoint>(
    cacheRoot,
    key,
    30 * 24 * 60 * 60 * 1000,
    async () => {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
        address.trim()
      )}`;
      const rows = await fetchJsonWithTimeout<Array<{ lat?: string; lon?: string }>>(url, 10_000);
      const first = rows[0];
      if (!first?.lat || !first?.lon) {
        throw new Error(`Adresse nicht gefunden: ${address}`);
      }
      return { lat: Number(first.lat), lng: Number(first.lon) };
    }
  );
  return data;
}

function latLngToWorldPx(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const sinLat = Math.sin((Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180);
  const scale = 256 * Math.pow(2, zoom);
  return {
    x: ((lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale,
  };
}

async function fetchOsmTileCached(
  z: number,
  x: number,
  y: number,
  cacheRoot: string
): Promise<Buffer | null> {
  const tileDir = path.join(cacheRoot, "osm-tiles");
  const filePath = path.join(tileDir, `${z}-${x}-${y}.png`);
  try {
    fs.mkdirSync(tileDir, { recursive: true });
    if (fs.existsSync(filePath)) {
      const stat = fs.statSync(filePath);
      if (Date.now() - stat.mtimeMs < 7 * 24 * 60 * 60 * 1000 && stat.size > 128) {
        return fs.readFileSync(filePath);
      }
    }
    const maxTile = Math.pow(2, z);
    const wrappedX = ((x % maxTile) + maxTile) % maxTile;
    if (y < 0 || y >= maxTile) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(
        `https://a.basemaps.cartocdn.com/rastertiles/voyager/${z}/${wrappedX}/${y}.png`,
        {
          signal: controller.signal,
          headers: { "User-Agent": USER_AGENT },
        }
      );
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 128) return null;
      const tmp = `${filePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, filePath);
      return buf;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export async function renderOsmRouteMapDataUri(opts: {
  primaryPoints: LatLngPoint[];
  altPoints: LatLngPoint[];
  start: LatLngPoint;
  end: LatLngPoint;
  widthPx: number;
  heightPx: number;
  cacheRoot: string;
}): Promise<string> {
  const { primaryPoints, altPoints, start, end, widthPx, heightPx, cacheRoot } = opts;
  const allPts = primaryPoints.length > 0 ? primaryPoints : [start, end];

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of allPts) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }

  const centerLat = (minLat + maxLat) / 2;
  const centerLng = (minLng + maxLng) / 2;

  let chosenZoom = 12;
  for (let z = 15; z >= 4; z--) {
    const pMin = latLngToWorldPx(maxLat, minLng, z);
    const pMax = latLngToWorldPx(minLat, maxLng, z);
    const spanX = Math.abs(pMax.x - pMin.x);
    const spanY = Math.abs(pMax.y - pMin.y);
    if (spanX <= widthPx * 0.72 && spanY <= heightPx * 0.72) {
      chosenZoom = z;
      break;
    }
  }

  const centerWorld = latLngToWorldPx(centerLat, centerLng, chosenZoom);
  const topLeftX = centerWorld.x - widthPx / 2;
  const topLeftY = centerWorld.y - heightPx / 2;

  const tileStartX = Math.floor(topLeftX / 256);
  const tileEndX = Math.floor((topLeftX + widthPx) / 256);
  const tileStartY = Math.floor(topLeftY / 256);
  const tileEndY = Math.floor((topLeftY + heightPx) / 256);

  const composites: sharp.OverlayOptions[] = [];
  const tilePromises: Array<Promise<void>> = [];

  for (let tx = tileStartX; tx <= tileEndX; tx++) {
    for (let ty = tileStartY; ty <= tileEndY; ty++) {
      tilePromises.push(
        (async () => {
          const buf = await fetchOsmTileCached(chosenZoom, tx, ty, cacheRoot);
          if (!buf) return;
          const destX = Math.round(tx * 256 - topLeftX);
          const destY = Math.round(ty * 256 - topLeftY);
          // Clip or compute visible slice inside canvas via sharp extract when tile extends out of frame
          const cropL = Math.max(0, -destX);
          const cropT = Math.max(0, -destY);
          const cropR = Math.min(256, widthPx - destX);
          const cropB = Math.min(256, heightPx - destY);
          if (cropR <= cropL || cropB <= cropT) return;
          const sliced =
            cropL > 0 || cropT > 0 || cropR < 256 || cropB < 256
              ? await sharp(buf)
                  .extract({ left: cropL, top: cropT, width: cropR - cropL, height: cropB - cropT })
                  .toBuffer()
              : buf;
          composites.push({
            input: sliced,
            left: Math.max(0, destX),
            top: Math.max(0, destY),
          });
        })()
      );
    }
  }
  await Promise.all(tilePromises);

  const toCanvas = (p: LatLngPoint) => {
    const w = latLngToWorldPx(p.lat, p.lng, chosenZoom);
    return `${(w.x - topLeftX).toFixed(1)},${(w.y - topLeftY).toFixed(1)}`;
  };
  const toCanvasXY = (p: LatLngPoint) => {
    const w = latLngToWorldPx(p.lat, p.lng, chosenZoom);
    return { x: w.x - topLeftX, y: w.y - topLeftY };
  };

  const altLine =
    altPoints.length >= 2
      ? `<polyline fill="none" stroke="#000000" stroke-width="4" stroke-dasharray="9 6" stroke-linecap="round" stroke-linejoin="round" points="${altPoints
          .map(toCanvas)
          .join(" ")}"/>`
      : "";
  const primaryLine =
    allPts.length >= 2
      ? `<polyline fill="none" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" points="${allPts
          .map(toCanvas)
          .join(
            " "
          )}"/><polyline fill="none" stroke="#0000FF" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" points="${allPts
          .map(toCanvas)
          .join(" ")}"/>`
      : "";

  const pA = toCanvasXY(start);
  const pB = toCanvasXY(end);

  const overlaySvg = `<svg width="${widthPx}" height="${heightPx}" xmlns="http://www.w3.org/2000/svg">
    ${altLine}
    ${primaryLine}
    <g>
      <circle cx="${pA.x.toFixed(1)}" cy="${pA.y.toFixed(1)}" r="15" fill="#0000FF" stroke="#FFFFFF" stroke-width="3"/>
      <text x="${pA.x.toFixed(1)}" y="${(pA.y + 5.5).toFixed(
        1
      )}" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="900" fill="#FFFFFF">A</text>
    </g>
    <g>
      <circle cx="${pB.x.toFixed(1)}" cy="${pB.y.toFixed(1)}" r="15" fill="#FF0000" stroke="#FFFFFF" stroke-width="3"/>
      <text x="${pB.x.toFixed(1)}" y="${(pB.y + 5.5).toFixed(
        1
      )}" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="900" fill="#FFFFFF">B</text>
    </g>
  </svg>`;

  composites.push({ input: Buffer.from(overlaySvg), left: 0, top: 0 });

  const png = await sharp({
    create: {
      width: widthPx,
      height: heightPx,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  })
    .composite(composites)
    .png({ compressionLevel: 6 })
    .toBuffer();

  return `data:image/png;base64,${png.toString("base64")}`;
}

export async function fetchOsmCommute(params: {
  origin: string;
  destination: string;
  travelMode: CommuteTravelMode;
  lang: AppLanguage;
  mapWidth: number;
  mapHeight: number;
  cacheRoot: string;
}): Promise<CommuteResult> {
  const [start, end] = await Promise.all([
    geocodeNominatim(params.origin, params.cacheRoot),
    geocodeNominatim(params.destination, params.cacheRoot),
  ]);

  const profile =
    params.travelMode === "BICYCLE"
      ? "cycling"
      : params.travelMode === "WALK"
        ? "foot"
        : "driving";

  const osrmUrl = `https://router.project-osrm.org/route/v1/${profile}/${start.lng.toFixed(
    6
  )},${start.lat.toFixed(6)};${end.lng.toFixed(6)},${end.lat.toFixed(
    6
  )}?overview=full&geometries=polyline&alternatives=true`;

  const cacheKey = `osrm-${profile}-${start.lat.toFixed(4)},${start.lng.toFixed(
    4
  )}-${end.lat.toFixed(4)},${end.lng.toFixed(4)}`;

  const { data: osrmData } = await cachedPluginData<{
    routes?: Array<{
      duration?: number;
      distance?: number;
      geometry?: string;
      legs?: Array<{ summary?: string }>;
    }>;
  }>(params.cacheRoot, cacheKey, 5 * 60 * 1000, () => fetchJsonWithTimeout(osrmUrl, 10_000));

  const rawRoutes = Array.isArray(osrmData.routes) ? osrmData.routes : [];
  if (rawRoutes.length === 0) {
    throw new Error(
      params.lang === "en"
        ? "OSRM could not find a route between these addresses."
        : "Keine Route zwischen diesen Adressen gefunden."
    );
  }

  const mapRoute = (
    r: NonNullable<typeof osrmData.routes>[number],
    idx: number
  ): RouteSummary => ({
    summary:
      r.legs?.[0]?.summary?.trim() ||
      (idx === 0
        ? params.lang === "en"
          ? "Recommended Route"
          : "Empfohlene Route"
        : params.lang === "en"
          ? `Alternative ${idx}`
          : `Alternative ${idx}`),
    distanceMeters: Math.max(0, Math.round(r.distance ?? 0)),
    durationSeconds: Math.max(60, Math.round(r.duration ?? 0)),
    staticDurationSeconds: null,
    delaySeconds: 0,
    encodedPolyline: r.geometry ?? "",
    startLatLng: start,
    endLatLng: end,
  });

  const primary = mapRoute(rawRoutes[0]!, 0);
  const alternatives = rawRoutes.slice(1, 3).map((r, i) => mapRoute(r, i + 1));
  const primaryPts = decodePolyline(primary.encodedPolyline);
  const altPts = alternatives[0] ? decodePolyline(alternatives[0].encodedPolyline) : [];

  const mapImageDataUri = await renderOsmRouteMapDataUri({
    primaryPoints: primaryPts,
    altPoints: altPts,
    start,
    end,
    widthPx: params.mapWidth,
    heightPx: params.mapHeight,
    cacheRoot: params.cacheRoot,
  });

  return {
    provider: "osm",
    primary,
    alternatives,
    severity: "unknown",
    mapImageDataUri,
    mapAttribution: "© OpenStreetMap contributors · CARTO",
    fetchedAtIso: new Date().toISOString(),
  };
}
