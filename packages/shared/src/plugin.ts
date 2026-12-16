import { z } from "zod";
import type { DitherPreset } from "./spectra6.js";

export type PluginFieldType =
  | "text"
  | "secret"
  | "number"
  | "slider"
  | "boolean"
  | "select"
  | "textarea"
  | "folder"
  | "string-list";

export interface PluginFieldOption {
  value: string;
  label: string;
}

export interface PluginFieldSchema {
  key: string;
  label: string;
  type: PluginFieldType;
  description?: string;
  placeholder?: string;
  required?: boolean;
  defaultValue?: unknown;
  min?: number;
  max?: number;
  step?: number;
  options?: PluginFieldOption[];
  group?: string;
}

export interface PluginManifest {
  id: string;
  name: string;
  description: string;
  category: "media" | "info" | "utility" | "entertainment";
  icon: string;
  recommendedPreset: DitherPreset;
  supportsSync?: boolean;
  fields: PluginFieldSchema[];
}

export const SECRET_MASK = "••••••••";

export const PluginManifestSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  category: z.enum(["media", "info", "utility", "entertainment"]),
  icon: z.string(),
  recommendedPreset: z.enum([
    "photo-calibrated",
    "photo-vivid",
    "editorial-crisp",
    "editorial-hybrid",
    "poster-art",
  ]),
  supportsSync: z.boolean().optional(),
  fields: z.array(z.any()),
});
