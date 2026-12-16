import type { HubRepository } from "../db/repositories.js";
import type { PluginRegistry } from "../plugins/registry.js";
import type { RenderService } from "./renderService.js";

const TICK_INTERVAL_MS = 30_000;
const PREDICTIVE_LEAD_MS = 180_000; // pre-render 3 minutes before expected device wakeup

export class PreRenderWorker {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly repo: HubRepository,
    private readonly registry: PluginRegistry,
    private readonly renderService: RenderService
  ) {}

  start(): void {
    if (this.timer) return;
    // Run initial warm-up tick shortly after boot
    const bootTimer = setTimeout(() => {
      void this.tick();
    }, 1500);
    bootTimer.unref();

    this.timer = setInterval(() => {
      void this.tick();
    }, TICK_INTERVAL_MS);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.syncDueModules();
      await this.preRenderDevices();
    } catch (err) {
      console.error("[PreRenderWorker] Tick failed:", err);
    } finally {
      this.running = false;
    }
  }

  private async syncDueModules(): Promise<void> {
    const instances = this.repo.listModuleInstanceRows();
    const nowMs = Date.now();

    for (const row of instances) {
      if (!row.enabled) continue;
      const plugin = this.registry.get(row.plugin_id);
      if (!plugin?.sync) continue;

      const dto = this.repo.rowToModuleDto(row);
      const url = typeof dto.config.googlePhotosUrl === "string" ? dto.config.googlePhotosUrl.trim() : "";
      if (!url) continue;

      const intervalMin =
        typeof dto.config.syncIntervalMinutes === "number" ? dto.config.syncIntervalMinutes : 360;
      const lastSyncIso =
        typeof dto.state.lastGPhotosSyncAt === "string" ? dto.state.lastGPhotosSyncAt : null;
      const lastSyncMs = lastSyncIso ? new Date(lastSyncIso).getTime() : 0;

      if (nowMs - lastSyncMs >= intervalMin * 60_000) {
        try {
          await this.renderService.syncModuleInstance(row.id);
        } catch (err) {
          console.warn(`[PreRenderWorker] Sync failed for module ${row.name}:`, err);
        }
      }
    }
  }

  private async preRenderDevices(): Promise<void> {
    const devices = this.repo.listDeviceRows();
    const nowMs = Date.now();

    for (const device of devices) {
      try {
        const cache = this.repo.getRenderCache(device.id);
        if (!cache) {
          await this.renderService.ensureDeviceRendered(device.id, false);
          continue;
        }

        const plan = this.renderService.getActivePlanForDevice(device, new Date(nowMs));
        if (cache.module_instance_id !== plan.selection.moduleInstanceId) {
          await this.renderService.ensureDeviceRendered(device.id, true);
          continue;
        }

        if (device.next_expected_wake_at) {
          const nextWakeMs = new Date(device.next_expected_wake_at).getTime();
          const renderedMs = new Date(cache.rendered_at).getTime();
          const leadThresholdMs = Math.max(
            PREDICTIVE_LEAD_MS,
            Math.min(600_000, plan.selection.effectiveIntervalSeconds * 350)
          );

          // Pre-render once right before the device wakes up if the current cache wasn't just rendered
          if (
            nextWakeMs - nowMs <= PREDICTIVE_LEAD_MS &&
            nextWakeMs - nowMs >= -60_000 &&
            nowMs - renderedMs >= leadThresholdMs
          ) {
            await this.renderService.ensureDeviceRendered(device.id, true);
          }
        }
      } catch (err) {
        console.warn(`[PreRenderWorker] Render failed for device ${device.slug}:`, err);
      }
    }
  }
}
