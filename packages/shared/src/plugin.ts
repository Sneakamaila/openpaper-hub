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

export interface PluginFieldCondition {
  field: string;
  equals?: unknown;
  notEquals?: unknown;
  in?: unknown[];
  notIn?: unknown[];
}

export interface PluginFieldVariant {
  id: string;
  when: PluginFieldCondition[];
  label?: string;
  description?: string;
  placeholder?: string;
  defaultValue?: unknown;
  options?: PluginFieldOption[];
  /** Optional mapping from an option value in another variant to the closest option value in this variant */
  valueMap?: Record<string, string>;
}

export interface PluginFieldGroup {
  id: string;
  label: string;
  description?: string;
  /** Collapse section by default unless any field (or activeKeys) has a non-default filled value */
  collapsible?: boolean;
  defaultOpen?: boolean;
  /** Optional explicit field keys used to detect whether a collapsible section has user config */
  activeKeys?: string[];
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
  width?: "full" | "half";
  visibleWhen?: PluginFieldCondition[];
  variants?: PluginFieldVariant[];
}

export interface PluginManifest {
  id: string;
  name: string;
  description: string;
  category: "media" | "info" | "utility" | "entertainment";
  icon: string;
  recommendedPreset: DitherPreset;
  supportsSync?: boolean;
  groups?: PluginFieldGroup[];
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
    "auto",
    "photo-calibrated",
    "photo-vivid",
    "editorial-crisp",
    "editorial-hybrid",
    "poster-art",
  ]),
  supportsSync: z.boolean().optional(),
  groups: z.array(z.any()).optional(),
  fields: z.array(z.any()),
});
