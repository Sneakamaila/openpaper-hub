import type { ZodType, ZodTypeDef } from "zod";
import type { AppLanguage, DeviceDto, PluginManifest } from "@openpaper/shared";
import type { HtmlRenderer } from "../imaging/htmlRenderer.js";

export interface PluginRenderContext<TConfig = Record<string, unknown>> {
  instanceId: string;
  instanceName: string;
  config: TConfig;
  state: Record<string, unknown>;
  updateState: (patch: Record<string, unknown>) => void;
  logicalWidth: number;
  logicalHeight: number;
  orientation: "portrait" | "landscape";
  device: DeviceDto | null;
  mediaDir: string;
  gphotosCacheDir: string;
  pluginCacheDir: string;
  timezone: string;
  language: AppLanguage;
  htmlRenderer: HtmlRenderer;
}

export type PluginRenderResult =
  | {
      kind: "image";
      buffer: Buffer;
      fit?: "cover" | "contain";
      meta?: Record<string, unknown>;
    }
  | {
      kind: "html";
      html: string;
      meta?: Record<string, unknown>;
    };

export interface PluginSyncContext<TConfig = Record<string, unknown>> {
  instanceId: string;
  instanceName: string;
  config: TConfig;
  state: Record<string, unknown>;
  updateState: (patch: Record<string, unknown>) => void;
  gphotosCacheDir: string;
  htmlRenderer: HtmlRenderer;
}

export interface PluginSyncResult {
  syncedCount: number;
  message: string;
}

export interface OpenPaperPlugin<TConfig = Record<string, unknown>> {
  manifest: PluginManifest;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  configSchema: ZodType<TConfig, ZodTypeDef, any>;
  defaultConfig: TConfig;
  render: (ctx: PluginRenderContext<TConfig>) => Promise<PluginRenderResult>;
  sync?: (ctx: PluginSyncContext<TConfig>) => Promise<PluginSyncResult>;
}
