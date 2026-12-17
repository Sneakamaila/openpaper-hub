import crypto from "node:crypto";
import fs from "node:fs";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  BATTERY_CUTOFF_MV,
  type SimulateWakeupInput,
  type SimulateWakeupResult,
} from "@openpaper/shared";
import type { AppConfig } from "../config.js";
import {
  safeJsonParse,
  type DeviceRow,
  type HubRepository,
  type RenderCacheRow,
} from "../db/repositories.js";
import {
  rowToScheduleInput,
  type RenderService,
} from "../scheduler/renderService.js";
import { calculateNextWakeup } from "../scheduler/sleepCalculator.js";

// Offline firmware (v0.1.41) often sends two back-to-back GETs ~25ms apart on button wakeups.
const BUTTON_TRIGGER_DEBOUNCE_MS = 10_000;
const lastButtonTriggerByDevice = new Map<string, number>();

export interface GatewayTelemetryInput {
  voltageMv: number | null;
  usbConnected: boolean | null;
  charging: boolean | null;
  rssi: number | null;
  firmwareVersion: string | null;
  displayModel: string | null;
  wakeupReason: string | null;
  orientation: number | null;
}

function parseIntHeader(val: string | string[] | undefined): number | null {
  if (typeof val !== "string" || val.trim() === "") return null;
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) ? n : null;
}

function parseBoolHeader(val: string | string[] | undefined): boolean | null {
  if (typeof val !== "string" || val.trim() === "") return null;
  if (val === "1" || val.toLowerCase() === "true") return true;
  if (val === "0" || val.toLowerCase() === "false") return false;
  return null;
}

function parseStringHeader(val: string | string[] | undefined): string | null {
  if (typeof val !== "string" || val.trim() === "") return null;
  return val.trim().slice(0, 64);
}

export function extractTelemetryFromHeaders(
  headers: Record<string, string | string[] | undefined>
): GatewayTelemetryInput {
  return {
    voltageMv: parseIntHeader(headers["x-openpaper-battery-millivolts"]),
    usbConnected: parseBoolHeader(headers["x-openpaper-usb-connected"]),
    charging: parseBoolHeader(headers["x-openpaper-charging"]),
    rssi: parseIntHeader(headers["x-openpaper-wifi-rssi"]),
    firmwareVersion: parseStringHeader(headers["x-openpaper-firmware-version"]),
    displayModel: parseStringHeader(headers["x-openpaper-display"]),
    wakeupReason: parseStringHeader(headers["x-openpaper-wakeup"]),
    orientation: parseIntHeader(headers["x-openpaper-orientation"]),
  };
}

function normalizeEtag(val: string | undefined): string {
  if (!val) return "";
  let s = val.trim();
  if (s.startsWith("W/")) s = s.slice(2).trim();
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    s = s.slice(1, -1);
  }
  return s;
}

function formatHttpDate(
  isoOrDate: string | Date | null | undefined,
  fallback: Date
): string {
  if (isoOrDate instanceof Date && !Number.isNaN(isoOrDate.getTime())) {
    return isoOrDate.toUTCString();
  }
  if (typeof isoOrDate === "string" && isoOrDate.trim() !== "") {
    const parsed = new Date(isoOrDate);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toUTCString();
    }
  }
  return fallback.toUTCString();
}

function checkBasicAuth(
  req: FastifyRequest,
  reply: FastifyReply,
  device: DeviceRow,
  repo: HubRepository
): boolean {
  if (!device.http_auth_user) return true;
  const expectedPass = repo.getDeviceHttpPassword(device);
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Basic ")) {
    repo.addSystemLog({
      level: "warn",
      category: "gateway",
      deviceId: device.id,
      message: `Unauthorized gateway request (missing Basic Auth) for /${device.slug}`,
      details: { ip: req.ip, url: req.url },
    });
    reply
      .code(401)
      .header("WWW-Authenticate", 'Basic realm="OpenPaper Hub"')
      .send({ error: "Authentication required" });
    return false;
  }
  const decoded = Buffer.from(auth.slice(6), "base64").toString("utf8");
  const sep = decoded.indexOf(":");
  if (sep < 0) {
    repo.addSystemLog({
      level: "warn",
      category: "gateway",
      deviceId: device.id,
      message: `Malformed Basic Auth header for /${device.slug}`,
      details: { ip: req.ip, url: req.url },
    });
    reply.code(401).send({ error: "Invalid credentials" });
    return false;
  }
  const user = decoded.slice(0, sep);
  const pass = decoded.slice(sep + 1);
  if (user !== device.http_auth_user || pass !== expectedPass) {
    repo.addSystemLog({
      level: "warn",
      category: "gateway",
      deviceId: device.id,
      message: `Rejected gateway request (wrong Basic Auth credentials) for /${device.slug}`,
      details: { ip: req.ip, url: req.url, user },
    });
    reply
      .code(401)
      .header("WWW-Authenticate", 'Basic realm="OpenPaper Hub"')
      .send({ error: "Invalid credentials" });
    return false;
  }
  return true;
}

export async function executeDeviceImageRequest(params: {
  device: DeviceRow;
  telemetry: GatewayTelemetryInput;
  ifNoneMatch?: string;
  isSimulated: boolean;
  cfg: AppConfig;
  repo: HubRepository;
  renderService: RenderService;
}): Promise<{
  status: 200 | 304;
  quotedEtag: string;
  lastModified: string;
  sleepSeconds: number;
  nextWakeAt: string;
  bmpBuffer?: Buffer;
  responseMs: number;
  moduleInstanceId: string | null;
  moduleName: string | null;
}> {
  const startMs = Date.now();
  const { device, telemetry, ifNoneMatch, isSimulated, cfg, repo, renderService } = params;

  const now = new Date();
  const effectiveDeviceRow: DeviceRow = {
    ...device,
    last_voltage_mv: telemetry.voltageMv ?? device.last_voltage_mv,
    last_orientation: telemetry.orientation ?? device.last_orientation,
  };

  // If real frame reported an orientation change while in auto mode, invalidate stale cache before rendering
  if (
    !isSimulated &&
    device.orientation_mode === "auto" &&
    telemetry.orientation !== null &&
    telemetry.orientation !== device.last_orientation
  ) {
    repo.invalidateDeviceRenderCache(device.id);
  }

  const hasActiveQuickSend = Boolean(
    effectiveDeviceRow.quick_send_path &&
      (effectiveDeviceRow.quick_send_until === null ||
        new Date(effectiveDeviceRow.quick_send_until).getTime() > now.getTime())
  );
  let forceRender = false;

  // Handle button wakeups and fallback rotation advances on real device wakeups
  if (!isSimulated) {
    const prePlan = renderService.getActivePlanForDevice(effectiveDeviceRow, now);
    if (telemetry.wakeupReason === "button") {
      const prevTriggerAt = lastButtonTriggerByDevice.get(device.id) ?? 0;
      const isDuplicateButtonGet = now.getTime() - prevTriggerAt < BUTTON_TRIGGER_DEBOUNCE_MS;
      if (!isDuplicateButtonGet) {
        lastButtonTriggerByDevice.set(device.id, now.getTime());
        const action = effectiveDeviceRow.button_wakeup_action || "rotate-next";
        if (action === "rotate-next" && !hasActiveQuickSend) {
          if (
            !prePlan.selection.isPinned &&
            prePlan.selection.ruleId &&
            prePlan.selection.rotation &&
            prePlan.selection.rotationLastServedAt !== null
          ) {
            repo.advanceScheduleRuleRotation(prePlan.selection.ruleId);
            forceRender = true;
            repo.addSystemLog({
              level: "info",
              category: "gateway",
              deviceId: device.id,
              message: `Button wakeup rotated "${prePlan.selection.ruleName}" on /${device.slug} -> ${prePlan.selection.rotation.nextModuleName}`,
              details: {
                ruleId: prePlan.selection.ruleId,
                nextModuleInstanceId: prePlan.selection.rotation.nextModuleInstanceId,
              },
            });
          }
        } else if (action === "rerender") {
          forceRender = true;
        }
      }
    } else if (
      !hasActiveQuickSend &&
      !prePlan.selection.isPinned &&
      prePlan.selection.ruleId &&
      prePlan.selection.rotation &&
      prePlan.selection.rotationLastServedAt !== null
    ) {
      const elapsedMs =
        now.getTime() - new Date(prePlan.selection.rotationLastServedAt).getTime();
      if (elapsedMs >= 30_000) {
        repo.advanceScheduleRuleRotation(prePlan.selection.ruleId);
        repo.addSystemLog({
          level: "info",
          category: "gateway",
          deviceId: device.id,
          message: `Advanced rotation "${prePlan.selection.ruleName}" on wakeup for /${device.slug} -> ${prePlan.selection.rotation.nextModuleName}`,
          details: {
            ruleId: prePlan.selection.ruleId,
            nextModuleInstanceId: prePlan.selection.rotation.nextModuleInstanceId,
          },
        });
      }
    }
  }

  let cache: RenderCacheRow | null = null;
  try {
    cache = await renderService.ensureDeviceRendered(device.id, forceRender, now);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    cache = repo.getRenderCache(device.id);
    if (!isSimulated) {
      repo.addSystemLog({
        level: "error",
        category: "gateway",
        deviceId: device.id,
        message: `Render failed on wakeup for /${device.slug}, falling back: ${errMsg}`,
      });
    }
  }
  const rules = repo.listScheduleRulesForDevice(device.id);
  const pinnedRow = effectiveDeviceRow.pinned_module_instance_id
    ? repo.getModuleInstanceRow(effectiveDeviceRow.pinned_module_instance_id)
    : null;
  const plan = calculateNextWakeup(
    rowToScheduleInput(effectiveDeviceRow),
    rules,
    now,
    cfg.timezone,
    pinnedRow?.name ?? null
  );

  const hasRenderedBmp = Boolean(cache && fs.existsSync(cache.bmp_path));
  const cacheMeta = cache ? safeJsonParse<Record<string, unknown>>(cache.meta_json, {}) : {};
  const isQuickSendServed = Boolean(cache && hasRenderedBmp && cacheMeta.quickSend === true);

  if (
    !isSimulated &&
    !isQuickSendServed &&
    !plan.selection.isPinned &&
    plan.selection.ruleId &&
    plan.selection.rotation
  ) {
    repo.markScheduleRuleServed(plan.selection.ruleId, now.toISOString());
  }

  const standbyFallback = hasRenderedBmp
    ? null
    : await renderService.renderStandbyBmp(effectiveDeviceRow);

  const etag = cache && hasRenderedBmp ? cache.etag : standbyFallback!.etag;
  const quotedEtag = `"${etag}"`;
  // Always emit a non-empty RFC 7231 Last-Modified header alongside ETag.
  // Prevents a cache deadlock in paperlesspaper-firmware-offline (v0.1.41)
  // where an empty Last-Modified matches a cleared settings.lastModified ("" == "")
  // after download errors or battery swaps.
  const lastModified = formatHttpDate(
    cache && hasRenderedBmp ? cache.rendered_at : now,
    now
  );
  const clientTag = normalizeEtag(ifNoneMatch);
  const isNotModified = Boolean(clientTag && clientTag === etag);

  let bmpBuffer: Buffer | undefined;
  let status: 200 | 304 = 200;

  if (isNotModified) {
    status = 304;
  } else if (cache && hasRenderedBmp) {
    bmpBuffer = fs.readFileSync(cache.bmp_path);
    status = 200;
  } else if (standbyFallback) {
    bmpBuffer = standbyFallback.bmpBuffer;
    status = 200;
  } else {
    throw new Error("Render-Cache für Gerät konnte nicht erstellt werden.");
  }

  const servedModuleInstanceId =
    cache && hasRenderedBmp && cache.module_instance_id ? cache.module_instance_id : null;
  const servedModuleName = isQuickSendServed
    ? typeof cacheMeta.quickSendLabel === "string" && cacheMeta.quickSendLabel
      ? `Quick Send: ${cacheMeta.quickSendLabel}`
      : "Quick Send"
    : servedModuleInstanceId
      ? plan.selection.moduleName
      : null;

  const responseMs = Date.now() - startMs;
  const nextWakeAt = plan.nextWakeAt.toISOString();

  repo.recordDeviceTelemetry({
    deviceId: device.id,
    voltageMv: telemetry.voltageMv,
    usbConnected: telemetry.usbConnected,
    charging: telemetry.charging,
    rssi: telemetry.rssi,
    firmwareVersion: telemetry.firmwareVersion,
    displayModel: telemetry.displayModel,
    wakeupReason: telemetry.wakeupReason,
    orientation: telemetry.orientation,
    httpStatus: status,
    servedEtag: etag,
    sleepSecondsSent: plan.sleepSeconds,
    nextExpectedWakeAt: nextWakeAt,
    responseMs,
    moduleInstanceId: servedModuleInstanceId,
    isSimulated,
  });

  if (!isSimulated) {
    const cutoffBattery =
      telemetry.voltageMv !== null && telemetry.voltageMv <= BATTERY_CUTOFF_MV;
    const lowBattery =
      device.eco_mode_enabled &&
      telemetry.voltageMv !== null &&
      telemetry.voltageMv <= device.eco_voltage_mv;
    const slowGateway = responseMs > 2000;
    const level = cutoffBattery || lowBattery || slowGateway ? "warn" : "info";
    repo.addSystemLog({
      level,
      category: "gateway",
      deviceId: device.id,
      message: cutoffBattery
        ? `Frame /${device.slug} below ${BATTERY_CUTOFF_MV} mV hardware cutoff (${telemetry.voltageMv} mV) — served HTTP ${status}`
        : `Frame /${device.slug} served HTTP ${status} (${servedModuleName ?? "Standby"}) in ${responseMs} ms`,
      details: {
        httpStatus: status,
        responseMs,
        sleepSeconds: plan.sleepSeconds,
        voltageMv: telemetry.voltageMv,
        rssi: telemetry.rssi,
        wakeupReason: telemetry.wakeupReason,
        lowBattery,
        cutoffBattery,
        slowGateway,
      },
    });
  }

  if (!isSimulated && device.last_seen_at === null && servedModuleInstanceId !== null) {
    setImmediate(() => {
      void renderService.ensureDeviceRendered(device.id, true).catch(() => undefined);
    });
  }

  return {
    status,
    quotedEtag,
    lastModified,
    sleepSeconds: plan.sleepSeconds,
    nextWakeAt,
    bmpBuffer,
    responseMs,
    moduleInstanceId: servedModuleInstanceId,
    moduleName: servedModuleName,
  };
}

export async function runSimulatedWakeup(params: {
  device: DeviceRow;
  input: SimulateWakeupInput;
  cfg: AppConfig;
  repo: HubRepository;
  renderService: RenderService;
}): Promise<SimulateWakeupResult> {
  const res = await executeDeviceImageRequest({
    device: params.device,
    telemetry: {
      voltageMv: params.input.voltageMv ?? params.device.last_voltage_mv ?? 5080,
      usbConnected: false,
      charging: false,
      rssi: params.input.rssi ?? params.device.last_rssi ?? -62,
      firmwareVersion: params.input.firmwareVersion ?? params.device.last_firmware_version ?? "0.1.35",
      displayModel: params.device.model,
      wakeupReason: params.input.wakeupReason ?? "timer",
      orientation: params.input.orientation ?? params.device.last_orientation ?? 0,
    },
    ifNoneMatch: params.input.ifNoneMatch,
    isSimulated: true,
    cfg: params.cfg,
    repo: params.repo,
    renderService: params.renderService,
  });

  const headers: Record<string, string> = {
    ETag: res.quotedEtag,
    "Last-Modified": res.lastModified,
    "X-OpenPaper-Sleep-Seconds": String(res.sleepSeconds),
    "Cache-Control": "no-cache",
  };
  if (res.status === 200 && res.bmpBuffer) {
    headers["Content-Type"] = "image/bmp";
    headers["Content-Length"] = String(res.bmpBuffer.length);
  }

  return {
    httpStatus: res.status,
    headers,
    bodyBytes: res.bmpBuffer?.length ?? 0,
    responseMs: res.responseMs,
    etag: res.quotedEtag,
    sleepSeconds: res.sleepSeconds,
    nextWakeAt: res.nextWakeAt,
    moduleName: res.moduleName,
  };
}

export function registerDeviceGatewayRoutes(
  app: FastifyInstance,
  cfg: AppConfig,
  repo: HubRepository,
  renderService: RenderService
): void {
  const imageHandler = async (
    req: FastifyRequest<{ Params: { slug: string } }>,
    reply: FastifyReply
  ) => {
    const device = repo.getDeviceRowBySlug(req.params.slug.toLowerCase());
    if (!device) {
      return reply.code(404).send({ error: "Device not found" });
    }
    if (!checkBasicAuth(req, reply, device, repo)) return;

    const telemetry = extractTelemetryFromHeaders(req.headers);
    const ifNoneMatch =
      typeof req.headers["if-none-match"] === "string"
        ? req.headers["if-none-match"]
        : undefined;

    try {
      const res = await executeDeviceImageRequest({
        device,
        telemetry,
        ifNoneMatch,
        isSimulated: false,
        cfg,
        repo,
        renderService,
      });

      reply
        .header("ETag", res.quotedEtag)
        .header("Last-Modified", res.lastModified)
        .header("X-OpenPaper-Sleep-Seconds", String(res.sleepSeconds))
        .header("Cache-Control", "no-cache");

      if (res.status === 304) {
        return reply.code(304).send();
      }

      return reply
        .code(200)
        .header("Content-Type", "image/bmp")
        .header("Content-Length", String(res.bmpBuffer!.length))
        .send(res.bmpBuffer!);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      repo.addSystemLog({
        level: "error",
        category: "gateway",
        deviceId: device.id,
        message: `Gateway failure for /${device.slug}: ${msg}`,
      });
      return reply.code(500).send({ error: msg });
    }
  };

  app.get("/d/:slug/i.bmp", imageHandler);
  app.get("/d/:slug/image.bmp", imageHandler);

  const settingsHandler = async (
    req: FastifyRequest<{ Params: { slug: string } }>,
    reply: FastifyReply
  ) => {
    const device = repo.getDeviceRowBySlug(req.params.slug.toLowerCase());
    if (!device) {
      return reply.code(404).send({ error: "Device not found" });
    }
    if (!checkBasicAuth(req, reply, device, repo)) return;

    const reqOrigin = req.headers.host
      ? `${req.protocol}://${req.headers.host}`
      : cfg.publicBaseUrl;
    const baseUrl =
      cfg.publicBaseUrl && !cfg.publicBaseUrl.includes("localhost")
        ? cfg.publicBaseUrl
        : reqOrigin;

    const payload = {
      timeout: device.default_interval_sec,
      motionWakeup: Boolean(device.motion_wakeup),
      chargerMode: false,
      autoRotation: Boolean(device.auto_rotation),
      downloadUrl: `${baseUrl}/d/${device.slug}/i.bmp`,
      httpAuthUser: device.http_auth_user,
      httpAuthPassword: repo.getDeviceHttpPassword(device),
    };

    const bodyJson = JSON.stringify(payload);
    const etag = crypto.createHash("sha256").update(bodyJson).digest("hex").slice(0, 16);
    const quotedEtag = `"${etag}"`;

    const clientTag = normalizeEtag(
      typeof req.headers["if-none-match"] === "string"
        ? req.headers["if-none-match"]
        : undefined
    );

    reply.header("ETag", quotedEtag).header("Cache-Control", "no-cache");
    if (clientTag && clientTag === etag) {
      return reply.code(304).send();
    }
    return reply.code(200).type("application/json").send(bodyJson);
  };

  app.get("/d/:slug/s.json", settingsHandler);
  app.get("/d/:slug/settings.json", settingsHandler);
}
