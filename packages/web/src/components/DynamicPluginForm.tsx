import React from "react";
import type { PluginFieldSchema } from "@openpaper/shared";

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
  return (
    <div className="space-y-4">
      {fields.map((field) => {
        const val = values[field.key] ?? field.defaultValue ?? "";

        if (field.type === "boolean") {
          return (
            <label
              key={field.key}
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3 hover:bg-stone-50"
            >
              <input
                type="checkbox"
                checked={Boolean(val)}
                onChange={(e) => onChange(field.key, e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-stone-300 text-stone-900"
              />
              <div>
                <div className="text-sm font-semibold text-stone-900">{field.label}</div>
                {field.description && (
                  <p className="text-xs text-stone-500">{field.description}</p>
                )}
              </div>
            </label>
          );
        }

        if (field.type === "select") {
          return (
            <div key={field.key}>
              <label className="block text-xs font-semibold text-stone-700">{field.label}</label>
              <select
                value={String(val)}
                onChange={(e) => onChange(field.key, e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                {field.options?.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {field.description && (
                <p className="mt-1 text-xs text-stone-500">{field.description}</p>
              )}
            </div>
          );
        }

        if (field.type === "folder") {
          return (
            <div key={field.key}>
              <label className="block text-xs font-semibold text-stone-700">{field.label}</label>
              <div className="mt-1 flex gap-2">
                <input
                  type="text"
                  value={String(val)}
                  onChange={(e) => onChange(field.key, e.target.value)}
                  placeholder={field.placeholder ?? ""}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
                {mediaFolders.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => onChange(field.key, e.target.value)}
                    aria-label="Ordner aus /media wählen"
                    className="max-w-[180px] rounded-lg border border-stone-300 bg-stone-50 px-2 py-2 text-xs font-medium text-stone-700"
                  >
                    <option value="" disabled>
                      Ordner wählen…
                    </option>
                    {mediaFolders.map((f) => (
                      <option key={f} value={f}>
                        {f === "" ? "/media (Alle)" : `/media/${f}`}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {field.description && (
                <p className="mt-1 text-xs text-stone-500">{field.description}</p>
              )}
            </div>
          );
        }

        if (field.type === "number") {
          return (
            <div key={field.key}>
              <label className="block text-xs font-semibold text-stone-700">{field.label}</label>
              <input
                type="number"
                min={field.min}
                max={field.max}
                step={field.step ?? 1}
                value={Number(val)}
                onChange={(e) => onChange(field.key, Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              {field.description && (
                <p className="mt-1 text-xs text-stone-500">{field.description}</p>
              )}
            </div>
          );
        }

        if (field.type === "textarea") {
          return (
            <div key={field.key}>
              <label className="block text-xs font-semibold text-stone-700">{field.label}</label>
              <textarea
                rows={3}
                value={String(val)}
                onChange={(e) => onChange(field.key, e.target.value)}
                placeholder={field.placeholder}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              {field.description && (
                <p className="mt-1 text-xs text-stone-500">{field.description}</p>
              )}
            </div>
          );
        }

        return (
          <div key={field.key}>
            <label className="block text-xs font-semibold text-stone-700">{field.label}</label>
            <input
              type={field.type === "secret" ? "password" : "text"}
              value={String(val)}
              onChange={(e) => onChange(field.key, e.target.value)}
              placeholder={field.placeholder}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            {field.description && (
              <p className="mt-1 text-xs text-stone-500">{field.description}</p>
            )}
          </div>
        );
      })}
    </div>
  );
};
