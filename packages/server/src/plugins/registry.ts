import type { AppLanguage, PluginManifest } from "@openpaper/shared";
import { animalPlugin } from "./animal/index.js";
import { artgalleryPlugin } from "./artgallery/index.js";
import { calendarPlugin } from "./calendar/index.js";
import { commutePlugin } from "./commute/index.js";
import { localizeManifest } from "./manifestI18n.js";
import { newspaperPlugin } from "./newspaper/index.js";
import { plexPlugin } from "./plex/index.js";
import { slideshowPlugin } from "./slideshow/index.js";
import { testcardPlugin } from "./testcard/index.js";
import type { OpenPaperPlugin } from "./types.js";
import { weatherPlugin } from "./weather/index.js";
import { wikipediaPlugin } from "./wikipedia/index.js";

export class PluginRegistry {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private readonly plugins = new Map<string, OpenPaperPlugin<any>>();

  constructor() {
    this.register(testcardPlugin);
    this.register(slideshowPlugin);
    this.register(artgalleryPlugin);
    this.register(plexPlugin);
    this.register(commutePlugin);
    this.register(weatherPlugin);
    this.register(newspaperPlugin);
    this.register(calendarPlugin);
    this.register(wikipediaPlugin);
    this.register(animalPlugin);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  register(plugin: OpenPaperPlugin<any>): void {
    this.plugins.set(plugin.manifest.id, plugin);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get(pluginId: string): OpenPaperPlugin<any> | undefined {
    return this.plugins.get(pluginId);
  }

  listManifests(lang: AppLanguage = "de"): PluginManifest[] {
    return Array.from(this.plugins.values()).map((p) => localizeManifest(p.manifest, lang));
  }
}
