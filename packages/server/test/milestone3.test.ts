import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_VERSION } from "@openpaper/shared";
import { buildOpenPaperApp, type OpenPaperAppContext } from "../src/app.js";
import { HtmlRenderer } from "../src/imaging/htmlRenderer.js";
import { commutePlugin } from "../src/plugins/commute/index.js";
import {
  buildGoogleRoutesRequest,
  buildGoogleStaticMapUrl,
  classifyTrafficSeverity,
  clearGoogleRoutesLatchForTests,
  decodePolyline,
  encodePolyline,
  GOOGLE_MAPS_SOLUTION_ID,
  GOOGLE_ROUTES_FIELD_MASK,
} from "../src/plugins/commute/routeEngine.js";
import { plexPlugin } from "../src/plugins/plex/index.js";
import { parsePlexContainerItems } from "../src/plugins/plex/plexClient.js";
import { PluginRegistry } from "../src/plugins/registry.js";

const cleanupDirs: string[] = [];
const cleanupApps: OpenPaperAppContext[] = [];
const cleanupServers: http.Server[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  clearGoogleRoutesLatchForTests();
  for (const s of cleanupServers.splice(0)) {
    await new Promise<void>((resolve) => s.close(() => resolve()));
  }
  for (const appCtx of cleanupApps.splice(0)) {
    await appCtx.close();
  }
  for (const d of cleanupDirs.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe("Milestone 3: Plex Cinema, Google Maps Commute & Config Export", () => {
  it("parses Plex movie and TV episode sessions cleanly", () => {
    const raw = {
      MediaContainer: {
        Metadata: [
          {
            ratingKey: "101",
            type: "movie",
            title: "Dune: Part Two",
            year: 2024,
            tagline: "Long live the fighters.",
            duration: 9_960_000,
            viewOffset: 3_600_000,
            audienceRating: 8.8,
            contentRating: "FSK 12",
            studio: "Legendary Pictures",
            thumb: "/library/metadata/101/thumb/1",
            Genre: [{ tag: "Sci-Fi" }, { tag: "Adventure" }],
            Media: [{ videoResolution: "4k", audioCodec: "truehd", audioChannels: 8 }],
            Player: { title: "Apple TV 4K", state: "playing" },
            User: { title: "Hendrik" },
          },
          {
            ratingKey: "202",
            type: "episode",
            title: "The Rains of Castamere",
            grandparentTitle: "Game of Thrones",
            parentIndex: 3,
            index: 9,
            thumb: "/library/metadata/202/thumb/1",
            grandparentThumb: "/library/metadata/200/thumb/1",
            Media: [{ videoResolution: "1080", audioCodec: "eac3", audioChannels: 6 }],
          },
        ],
      },
    };

    const items = parsePlexContainerItems(raw, true);
    expect(items).toHaveLength(2);

    const movie = items[0]!;
    expect(movie.title).toBe("Dune: Part Two");
    expect(movie.videoResolution).toBe("4K UHD");
    expect(movie.audioBadge).toBe("TrueHD 7.1");
    expect(movie.playerTitle).toBe("Apple TV 4K");
    expect(movie.isNowPlaying).toBe(true);

    const ep = items[1]!;
    expect(ep.grandparentTitle).toBe("Game of Thrones");
    expect(ep.parentIndex).toBe(3);
    expect(ep.index).toBe(9);
    // Series poster takes priority over episode still
    expect(ep.thumbPath).toBe("/library/metadata/200/thumb/1");
    expect(ep.audioBadge).toBe("DD+ 5.1");
  });

  it("renders Plex setup card when unconfigured and live Now Showing poster against local mock server", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-plex-"));
    cleanupDirs.push(tmpDir);

    const samplePng = await sharp({
      create: { width: 240, height: 360, channels: 3, background: { r: 220, g: 50, b: 40 } },
    })
      .png()
      .toBuffer();

    const server = http.createServer((req, res) => {
      if (req.headers["x-plex-token"] !== "valid-test-token") {
        res.statusCode = 401;
        res.end("Unauthorized");
        return;
      }
      if (req.url?.startsWith("/status/sessions")) {
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            MediaContainer: {
              Metadata: [
                {
                  ratingKey: "501",
                  type: "movie",
                  title: "Interstellar",
                  year: 2014,
                  tagline: "Mankind was born on Earth. It was never meant to die here.",
                  duration: 10_140_000,
                  viewOffset: 5_070_000,
                  audienceRating: 8.7,
                  thumb: "/library/metadata/501/thumb/1",
                  Genre: [{ tag: "Sci-Fi" }, { tag: "Drama" }],
                  Media: [{ videoResolution: "4k", audioCodec: "eac3", audioChannels: 6 }],
                  Player: { title: "Living Room TV", state: "playing" },
                },
              ],
            },
          })
        );
        return;
      }
      if (req.url?.startsWith("/photo/:/transcode")) {
        res.setHeader("Content-Type", "image/png");
        res.end(samplePng);
        return;
      }
      res.statusCode = 404;
      res.end("Not found");
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    cleanupServers.push(server);
    const port = (server.address() as { port: number }).port;

    const renderer = new HtmlRenderer(null);

    // 1. Missing token renders clean localized setup card
    const setupRes = await plexPlugin.render({
      instanceId: "p-setup",
      instanceName: "Plex",
      config: { ...plexPlugin.defaultConfig, plexToken: "" },
      state: {},
      updateState: () => undefined,
      logicalWidth: 1200,
      logicalHeight: 1600,
      orientation: "portrait",
      device: null,
      mediaDir: tmpDir,
      gphotosCacheDir: tmpDir,
      pluginCacheDir: tmpDir,
      timezone: "Europe/Berlin",
      language: "de",
      htmlRenderer: renderer,
    });
    expect(setupRes.kind).toBe("html");
    if (setupRes.kind === "html") {
      expect(setupRes.html).toContain("Plex Server verbinden");
    }

    // 2. Live session renders Now Showing marquee, embedded poster, and 50% progress bar
    let savedState: Record<string, unknown> = {};
    const liveRes = await plexPlugin.render({
      instanceId: "p-live",
      instanceName: "Plex Kino",
      config: {
        ...plexPlugin.defaultConfig,
        serverUrl: `http://127.0.0.1:${port}`,
        plexToken: "valid-test-token",
        showViewerInfo: true,
      },
      state: savedState,
      updateState: (patch) => {
        savedState = { ...savedState, ...patch };
      },
      logicalWidth: 1200,
      logicalHeight: 1600,
      orientation: "portrait",
      device: null,
      mediaDir: tmpDir,
      gphotosCacheDir: tmpDir,
      pluginCacheDir: tmpDir,
      timezone: "Europe/Berlin",
      language: "de",
      htmlRenderer: renderer,
    });

    expect(liveRes.kind).toBe("html");
    if (liveRes.kind === "html") {
      expect(liveRes.html).toContain("LÄUFT GERADE");
      expect(liveRes.html).toContain("Interstellar");
      expect(liveRes.html).toContain("Living Room TV");
      expect(liveRes.html).toContain("width:50%");
      expect(liveRes.html).toContain("data:image/jpeg;base64,");
    }
    expect(savedState.lastRatingKey).toBe("501");

    // 3. Full-bleed poster layout works edge-to-edge on Portrait (epd13) and Landscape (epd7) with zero overlay text
    for (const dims of [
      { w: 1200, h: 1600, orientation: "portrait" as const },
      { w: 800, h: 480, orientation: "landscape" as const },
    ]) {
      const fullRes = await plexPlugin.render({
        instanceId: "p-full",
        instanceName: "Plex Vollbild",
        config: {
          ...plexPlugin.defaultConfig,
          serverUrl: `http://127.0.0.1:${port}`,
          plexToken: "valid-test-token",
          layoutStyle: "poster-fullbleed",
        },
        state: {},
        updateState: () => undefined,
        logicalWidth: dims.w,
        logicalHeight: dims.h,
        orientation: dims.orientation,
        device: null,
        mediaDir: tmpDir,
        gphotosCacheDir: tmpDir,
        pluginCacheDir: tmpDir,
        timezone: "Europe/Berlin",
        language: "de",
        htmlRenderer: renderer,
      });
      expect(fullRes.kind).toBe("html");
      if (fullRes.kind === "html") {
        expect(fullRes.html).toContain('class="fullbleed-poster"');
        expect(fullRes.html).toContain("object-fit: cover");
        expect(fullRes.html).toContain("data:image/jpeg;base64,");
        expect(fullRes.html).not.toContain("LÄUFT GERADE");
        expect(fullRes.html).not.toContain("Living Room TV");
        expect(fullRes.meta?.layoutStyle).toBe("poster-fullbleed");
      }
    }

    // 4. Verify bilingual DE & EN manifest labels for the new layout style
    const registry = new PluginRegistry();
    const dePlex = registry.listManifests("de").find((m) => m.id === "plex");
    const enPlex = registry.listManifests("en").find((m) => m.id === "plex");
    const deOpts = dePlex?.fields.find((f) => f.key === "layoutStyle")?.options ?? [];
    const enOpts = enPlex?.fields.find((f) => f.key === "layoutStyle")?.options ?? [];
    expect(deOpts.find((o) => o.value === "poster-fullbleed")?.label).toBe(
      "Pures Filmplakat (Randlos)"
    );
    expect(enOpts.find((o) => o.value === "poster-fullbleed")?.label).toBe(
      "Pure Movie Poster (Full-Bleed)"
    );
  });

  it("enforces Google Maps Routes v2 & Static Maps ToS compliance, rate-limit latch, and renders traffic UI", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-commute-"));
    cleanupDirs.push(tmpDir);

    // 1. Polyline roundtrip
    const encoded = encodePolyline([
      { lat: 52.52, lng: 13.405 },
      { lat: 52.516, lng: 13.377 },
    ]);
    const decoded = decodePolyline(encoded);
    expect(decoded).toHaveLength(2);
    expect(decoded[0]!.lat).toBeCloseTo(52.52, 4);
    expect(decoded[1]!.lng).toBeCloseTo(13.377, 4);

    // 2. Traffic severity thresholds
    expect(classifyTrafficSeverity(1200, 1200, true)).toBe("free");
    expect(classifyTrafficSeverity(1440, 1200, true)).toBe("moderate");
    expect(classifyTrafficSeverity(2000, 1200, true)).toBe("heavy");
    expect(classifyTrafficSeverity(1200, null, false)).toBe("unknown");

    // 3. Google Routes v2 request compliance (Solution ID + FieldMask + TRAFFIC_AWARE only on DRIVE)
    const driveReq = buildGoogleRoutesRequest({
      origin: "Berlin Hbf",
      destination: "Alexanderplatz, Berlin",
      travelMode: "DRIVE",
      apiKey: "AIza-test-key",
      lang: "de",
    });
    expect(driveReq.headers["X-Goog-Maps-Solution-ID"]).toBe(GOOGLE_MAPS_SOLUTION_ID);
    expect(driveReq.headers["X-Goog-FieldMask"]).toBe(GOOGLE_ROUTES_FIELD_MASK);
    expect(driveReq.body.routingPreference).toBe("TRAFFIC_AWARE");

    const walkReq = buildGoogleRoutesRequest({
      origin: "Berlin Hbf",
      destination: "Alexanderplatz, Berlin",
      travelMode: "WALK",
      apiKey: "AIza-test-key",
      lang: "en",
    });
    expect(walkReq.body.routingPreference).toBeUndefined();

    // 4. Static Map URL attribution & styling
    const staticUrl = buildGoogleStaticMapUrl({
      apiKey: "AIza-test-key",
      primary: {
        summary: "A100",
        distanceMeters: 15200,
        durationSeconds: 1800,
        staticDurationSeconds: 1200,
        delaySeconds: 600,
        encodedPolyline: encoded,
        startLatLng: { lat: 52.52, lng: 13.405 },
        endLatLng: { lat: 52.516, lng: 13.377 },
      },
      alternatives: [],
      severity: "heavy",
      width: 1100,
      height: 700,
      lang: "de",
    });
    expect(staticUrl).toContain(`solution_id=${GOOGLE_MAPS_SOLUTION_ID}`);
    expect(staticUrl).toContain("markers=");
    expect(staticUrl).toContain("path=");

    // 5. Rate-limit latch: HTTP 429 is never auto-retried and second call returns latched error without network call
    const fakeMapPng = await sharp({
      create: { width: 400, height: 300, channels: 3, background: { r: 240, g: 242, b: 245 } },
    })
      .png()
      .toBuffer();

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("routes.googleapis.com")) {
        return new Response(
          JSON.stringify({ error: { message: "Quota exceeded for test" } }),
          { status: 429, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("unexpected", { status: 500 });
    });

    const renderer = new HtmlRenderer(null);
    const errRes1 = await commutePlugin.render({
      instanceId: "c-latch",
      instanceName: "Arbeitsweg",
      config: {
        ...commutePlugin.defaultConfig,
        origin: "Origin Str 1",
        destination: "Dest Str 2",
        googleMapsApiKey: "AIza-latch-key",
        showWeatherStrip: false,
      },
      state: {},
      updateState: () => undefined,
      logicalWidth: 1200,
      logicalHeight: 1600,
      orientation: "portrait",
      device: null,
      mediaDir: tmpDir,
      gphotosCacheDir: tmpDir,
      pluginCacheDir: tmpDir,
      timezone: "Europe/Berlin",
      language: "de",
      htmlRenderer: renderer,
    });
    expect(errRes1.kind).toBe("html");
    if (errRes1.kind === "html") expect(errRes1.html).toContain("429");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Immediate second attempt hits latch -> still only 1 fetch call total!
    await commutePlugin.render({
      instanceId: "c-latch",
      instanceName: "Arbeitsweg",
      config: {
        ...commutePlugin.defaultConfig,
        origin: "Origin Str 1",
        destination: "Dest Str 2",
        googleMapsApiKey: "AIza-latch-key",
        showWeatherStrip: false,
      },
      state: {},
      updateState: () => undefined,
      logicalWidth: 1200,
      logicalHeight: 1600,
      orientation: "portrait",
      device: null,
      mediaDir: tmpDir,
      gphotosCacheDir: tmpDir,
      pluginCacheDir: tmpDir,
      timezone: "Europe/Berlin",
      language: "de",
      htmlRenderer: renderer,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 6. Successful Google Routes + Maps Static API render without caching Google map PNG to disk
    fetchMock.mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("routes.googleapis.com")) {
        return new Response(
          JSON.stringify({
            routes: [
              {
                duration: "2400s",
                staticDuration: "1500s",
                distanceMeters: 21400,
                description: "A100 Stadtring",
                polyline: { encodedPolyline: encoded },
                legs: [
                  {
                    startLocation: { latLng: { latitude: 52.52, longitude: 13.405 } },
                    endLocation: { latLng: { latitude: 52.516, longitude: 13.377 } },
                  },
                ],
              },
              {
                duration: "2700s",
                staticDuration: "1600s",
                distanceMeters: 24100,
                description: "B1 Ost-West",
                polyline: { encodedPolyline: encoded },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("maps.googleapis.com/maps/api/staticmap")) {
        return new Response(new Uint8Array(fakeMapPng), {
          status: 200,
          headers: { "Content-Type": "image/png" },
        });
      }
      return new Response("not mocked", { status: 404 });
    });

    const okRes = await commutePlugin.render({
      instanceId: "c-ok",
      instanceName: "Morning Commute",
      config: {
        ...commutePlugin.defaultConfig,
        origin: "Start Str 1, Berlin",
        destination: "Ziel Str 2, Berlin",
        googleMapsApiKey: "AIza-ok-key",
        showWeatherStrip: false,
      },
      state: {},
      updateState: () => undefined,
      logicalWidth: 800,
      logicalHeight: 480,
      orientation: "landscape",
      device: null,
      mediaDir: tmpDir,
      gphotosCacheDir: tmpDir,
      pluginCacheDir: tmpDir,
      timezone: "Europe/Berlin",
      language: "de",
      htmlRenderer: renderer,
    });
    expect(okRes.kind).toBe("html");
    if (okRes.kind === "html") {
      expect(okRes.html).toContain("40 Min.");
      expect(okRes.html).toContain("A100 Stadtring");
      expect(okRes.html).toContain("#FF0000"); // heavy traffic banner (>15 min delay)
      expect(okRes.html).toContain("data:image/png;base64,");
      expect(okRes.html).toContain("© Google");
    }
    // Verify Google Static Map image was NEVER saved to disk cache
    const cachedFiles = fs.readdirSync(tmpDir);
    expect(cachedFiles.some((f) => f.startsWith("img-"))).toBe(false);
  });

  it("exports full system configuration backup JSON with all secret keys masked", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "openpaper-export-"));
    cleanupDirs.push(tmpDir);

    const ctx = await buildOpenPaperApp({
      configDir: tmpDir,
      mediaDir: tmpDir,
      startWorker: false,
    });
    cleanupApps.push(ctx);

    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/api/modules",
      payload: {
        pluginId: "plex",
        name: "Wohnzimmer Kino",
        config: {
          serverUrl: "http://192.168.1.100:32400",
          plexToken: "my-top-secret-plex-token-123",
        },
      },
    });
    expect(createRes.statusCode).toBe(201);

    const exportRes = await ctx.app.inject({
      method: "GET",
      url: "/api/system/export",
    });
    expect(exportRes.statusCode).toBe(200);
    expect(exportRes.headers["content-disposition"]).toContain("attachment;");
    expect(exportRes.headers["content-disposition"]).toContain("openpaper-hub-backup-");

    const bodyText = exportRes.body;
    expect(bodyText).not.toContain("my-top-secret-plex-token-123");

    const parsed = JSON.parse(bodyText) as {
      version: string;
      devices: unknown[];
      modules: Array<{ pluginId: string; config: Record<string, unknown> }>;
      schedules: unknown[];
    };
    expect(parsed.version).toBe(APP_VERSION);
    expect(parsed.devices.length).toBeGreaterThanOrEqual(1);
    expect(parsed.schedules.length).toBeGreaterThanOrEqual(1);
    const plexMod = parsed.modules.find((m) => m.pluginId === "plex");
    expect(plexMod?.config.plexToken).toBe("••••••••");
  });
});
