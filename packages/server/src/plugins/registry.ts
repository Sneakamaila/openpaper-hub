import type { PluginManifest } from "@openpaper/shared";
import { slideshowPlugin } from "./slideshow/index.js";
import { testcardPlugin } from "./testcard/index.js";
import type { OpenPaperPlugin } from "./types.js";

export class PluginRegistry {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private readonly plugins = new Map<string, OpenPaperPlugin<any>>();

  constructor() {
    this.register(testcardPlugin);
    this.register(slideshowPlugin);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  register(plugin: OpenPaperPlugin<any>): void {
    this.plugins.set(plugin.manifest.id, plugin);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get(pluginId: string): OpenPaperPlugin<any> | undefined {
    return this.plugins.get(pluginId);
  }

  listManifests(): PluginManifest[] {
    return Array.from(this.plugins.values()).map((p) => p.manifest);
  }
}
