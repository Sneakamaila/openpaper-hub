import React from "react";
import type { PluginFieldSchema } from "@openpaper/shared";
import { useI18n } from "../i18n";
import { Switch } from "./ui";

interface DynamicPluginFormProps {
  fields: PluginFieldSchema[];
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  mediaFolders?: string[];
}

export const DynamicPluginForm: React.FC<DynamicPluginFormProps> = ({
  fields,
  values,
  onChange,
  mediaFolders = [],
}) => {
  const { tr } = useI18n();
  return (
    <div className="space-y-4">
      {fields.map((field) => {
        const val = values[field.key] ?? field.defaultValue ?? "";

        if (field.type === "boolean") {
          return (
            <div key={field.key} className="studio-subcard p-3.5">
              <Switch
                checked={Boolean(val)}
                onChange={(checked) => onChange(field.key, checked)}
                label={field.label}
                description={field.description}
              />
            </div>
          );
        }

        if (field.type === "select") {
          return (
            <div key={field.key}>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {field.label}
              </label>
              <select
                value={String(val)}
                onChange={(e) => onChange(field.key, e.target.value)}
                className="studio-input mt-1.5"
              >
                {field.options?.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {field.description && (
                <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
                  {field.description}
                </p>
              )}
            </div>
          );
        }

        if (field.type === "folder") {
          return (
            <div key={field.key}>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {field.label}
              </label>
              <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={String(val)}
                  onChange={(e) => onChange(field.key, e.target.value)}
                  placeholder={field.placeholder ?? ""}
                  className="studio-input min-w-0 flex-1"
                />
                {mediaFolders.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => onChange(field.key, e.target.value)}
                    aria-label={tr("Ordner aus /media wählen", "Choose folder from /media")}
                    className="studio-input w-full sm:max-w-[200px]"
                  >
                    <option value="" disabled>
                      {tr("Ordner wählen…", "Select folder…")}
                    </option>
                    {mediaFolders.map((f) => (
                      <option key={f} value={f}>
                        {f === "" ? tr("/media (Alle)", "/media (All)") : `/media/${f}`}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {field.description && (
                <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
                  {field.description}
                </p>
              )}
            </div>
          );
        }

        if (field.type === "number") {
          return (
            <div key={field.key}>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {field.label}
              </label>
              <input
                type="number"
                min={field.min}
                max={field.max}
                step={field.step ?? 1}
                value={Number(val)}
                onChange={(e) => onChange(field.key, Number(e.target.value))}
                className="studio-input mt-1.5"
              />
              {field.description && (
                <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
                  {field.description}
                </p>
              )}
            </div>
          );
        }

        if (field.type === "textarea") {
          return (
            <div key={field.key}>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {field.label}
              </label>
              <textarea
                rows={3}
                value={String(val)}
                onChange={(e) => onChange(field.key, e.target.value)}
                placeholder={field.placeholder}
                className="studio-input mt-1.5"
              />
              {field.description && (
                <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
                  {field.description}
                </p>
              )}
            </div>
          );
        }

        return (
          <div key={field.key}>
            <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
              {field.label}
            </label>
            <input
              type={field.type === "secret" ? "password" : "text"}
              value={String(val)}
              onChange={(e) => onChange(field.key, e.target.value)}
              placeholder={field.placeholder}
              className="studio-input mt-1.5"
            />
            {field.description && (
              <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
                {field.description}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
};
