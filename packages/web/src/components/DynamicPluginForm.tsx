import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff } from "lucide-react";
import type {
  PluginFieldCondition,
  PluginFieldGroup,
  PluginFieldSchema,
  PluginFieldVariant,
} from "@openpaper/shared";
import { useI18n } from "../i18n";
import { Switch } from "./ui";

interface DynamicPluginFormProps {
  fields: PluginFieldSchema[];
  groups?: PluginFieldGroup[];
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  mediaFolders?: string[];
  resetKey?: string;
}

function matchesConditions(
  conditions: PluginFieldCondition[] | undefined,
  values: Record<string, unknown>,
  fieldMap: Map<string, PluginFieldSchema>
): boolean {
  if (!conditions || conditions.length === 0) return true;
  return conditions.every((cond) => {
    const targetField = fieldMap.get(cond.field);
    const current = values[cond.field] ?? targetField?.defaultValue;
    if (cond.equals !== undefined && current !== cond.equals) return false;
    if (cond.notEquals !== undefined && current === cond.notEquals) return false;
    if (cond.in !== undefined && !cond.in.includes(current)) return false;
    if (cond.notIn !== undefined && cond.notIn.includes(current)) return false;
    return true;
  });
}

function isFieldVisible(
  field: PluginFieldSchema,
  values: Record<string, unknown>,
  fieldMap: Map<string, PluginFieldSchema>
): boolean {
  return matchesConditions(field.visibleWhen, values, fieldMap);
}

function resolveFieldVariant(
  field: PluginFieldSchema,
  values: Record<string, unknown>,
  fieldMap: Map<string, PluginFieldSchema>
): { resolved: PluginFieldSchema; activeVariant?: PluginFieldVariant } {
  if (!field.variants || field.variants.length === 0) {
    return { resolved: field };
  }
  const activeVariant = field.variants.find((v) =>
    matchesConditions(v.when, values, fieldMap)
  );
  if (!activeVariant) {
    return { resolved: field };
  }
  return {
    resolved: {
      ...field,
      label: activeVariant.label ?? field.label,
      description: activeVariant.description ?? field.description,
      placeholder: activeVariant.placeholder ?? field.placeholder,
      defaultValue:
        activeVariant.defaultValue !== undefined ? activeVariant.defaultValue : field.defaultValue,
      options: activeVariant.options ?? field.options,
    },
    activeVariant,
  };
}

function getValidSelectValue(
  resolved: PluginFieldSchema,
  activeVariant: PluginFieldVariant | undefined,
  rawVal: unknown
): string {
  const options = resolved.options;
  const rawStr = rawVal === undefined || rawVal === null ? "" : String(rawVal);
  if (!options || options.length === 0) return rawStr;
  if (options.some((o) => o.value === rawStr)) return rawStr;
  const mapped = activeVariant?.valueMap?.[rawStr];
  if (mapped && options.some((o) => o.value === mapped)) return mapped;
  const defStr =
    resolved.defaultValue === undefined || resolved.defaultValue === null
      ? ""
      : String(resolved.defaultValue);
  if (defStr && options.some((o) => o.value === defStr)) return defStr;
  return options[0]!.value;
}

function isFieldPopulated(
  field: PluginFieldSchema,
  values: Record<string, unknown>
): boolean {
  const val = values[field.key];
  if (val === undefined || val === null || val === field.defaultValue) return false;
  if (typeof val === "string") return val.trim().length > 0;
  if (typeof val === "number") return Number.isFinite(val) && val !== 0;
  if (typeof val === "boolean") return val !== Boolean(field.defaultValue);
  return true;
}

function isGroupActive(
  group: PluginFieldGroup,
  groupFields: PluginFieldSchema[],
  values: Record<string, unknown>
): boolean {
  const keysToCheck = group.activeKeys
    ? groupFields.filter((f) => group.activeKeys!.includes(f.key))
    : groupFields;
  return keysToCheck.some((f) => isFieldPopulated(f, values));
}

export const DynamicPluginForm: React.FC<DynamicPluginFormProps> = ({
  fields,
  groups,
  values,
  onChange,
  mediaFolders = [],
  resetKey,
}) => {
  const { tr } = useI18n();
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [draftNumbers, setDraftNumbers] = useState<Record<string, string>>({});

  const fieldMap = new Map(fields.map((f) => [f.key, f]));

  useEffect(() => {
    const nextOpen: Record<string, boolean> = {};
    for (const g of groups ?? []) {
      if (!g.collapsible) continue;
      const gFields = fields.filter((f) => f.group === g.id);
      nextOpen[g.id] = Boolean(g.defaultOpen) || isGroupActive(g, gFields, values);
    }
    setOpenGroups(nextOpen);
    setRevealedSecrets({});
    setDraftNumbers({});
  }, [resetKey]);

  useEffect(() => {
    for (const f of fields) {
      if (f.type !== "select" || !f.variants || f.variants.length === 0) continue;
      if (!isFieldVisible(f, values, fieldMap)) continue;
      const rawVal = values[f.key];
      if (rawVal === undefined || rawVal === null) continue;
      const currStr = String(rawVal);
      const { resolved, activeVariant } = resolveFieldVariant(f, values, fieldMap);
      if (!resolved.options || resolved.options.length === 0) continue;
      if (!resolved.options.some((o) => o.value === currStr)) {
        const reconciled = getValidSelectValue(resolved, activeVariant, currStr);
        if (reconciled !== currStr) {
          onChange(f.key, reconciled);
        }
      }
    }
  }, [fields, values, resetKey]);

  const handleFieldChange = (changedKey: string, nextValue: unknown) => {
    onChange(changedKey, nextValue);
    const nextValues = { ...values, [changedKey]: nextValue };
    for (const f of fields) {
      if (f.key === changedKey || f.type !== "select" || !f.variants || f.variants.length === 0) {
        continue;
      }
      if (!isFieldVisible(f, nextValues, fieldMap)) continue;
      const { resolved, activeVariant } = resolveFieldVariant(f, nextValues, fieldMap);
      const curr = String(nextValues[f.key] ?? resolved.defaultValue ?? "");
      const reconciled = getValidSelectValue(resolved, activeVariant, curr);
      if (reconciled !== curr) {
        onChange(f.key, reconciled);
      }
    }
  };

  const visibleFields = fields.filter((f) => isFieldVisible(f, values, fieldMap));

  const renderField = (field: PluginFieldSchema, insideGroup: boolean) => {
    const { resolved, activeVariant } = resolveFieldVariant(field, values, fieldMap);
    const val = values[resolved.key] ?? resolved.defaultValue ?? "";
    const spanClass = insideGroup
      ? resolved.width === "half"
        ? "sm:col-span-1"
        : "sm:col-span-2"
      : "";

    if (resolved.type === "boolean") {
      return (
        <div
          key={resolved.key}
          className={
            insideGroup
              ? `${spanClass} flex h-full items-center rounded-xl border border-stone-200/80 bg-white px-3.5 py-2.5 dark:border-white/[0.07] dark:bg-[#0d1016]/70`
              : "studio-subcard p-3.5"
          }
        >
          <div className="w-full">
            <Switch
              checked={Boolean(val)}
              onChange={(checked) => handleFieldChange(resolved.key, checked)}
              label={resolved.label}
              description={resolved.description}
            />
          </div>
        </div>
      );
    }

    if (resolved.type === "select") {
      const selectValue = getValidSelectValue(resolved, activeVariant, val);
      return (
        <div key={resolved.key} className={spanClass}>
          <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
            {resolved.label}
          </label>
          <select
            value={selectValue}
            onChange={(e) => handleFieldChange(resolved.key, e.target.value)}
            className="studio-input mt-1.5"
          >
            {resolved.options?.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {resolved.description && (
            <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
              {resolved.description}
            </p>
          )}
        </div>
      );
    }

    if (resolved.type === "folder") {
      return (
        <div key={resolved.key} className={spanClass}>
          <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
            {resolved.label}
          </label>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={String(val)}
              onChange={(e) => handleFieldChange(resolved.key, e.target.value)}
              placeholder={resolved.placeholder ?? ""}
              className="studio-input min-w-0 flex-1"
            />
            {mediaFolders.length > 0 && (
              <select
                value=""
                onChange={(e) => handleFieldChange(resolved.key, e.target.value)}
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
          {resolved.description && (
            <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
              {resolved.description}
            </p>
          )}
        </div>
      );
    }

    if (resolved.type === "number") {
      const displayVal =
        draftNumbers[resolved.key] !== undefined
          ? draftNumbers[resolved.key]
          : val === "" || val === undefined || val === null
            ? ""
            : String(Number(val));
      return (
        <div key={resolved.key} className={spanClass}>
          <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
            {resolved.label}
          </label>
          <input
            type="number"
            min={resolved.min}
            max={resolved.max}
            step={resolved.step ?? 1}
            value={displayVal}
            onChange={(e) => {
              const raw = e.target.value;
              setDraftNumbers((prev) => ({ ...prev, [resolved.key]: raw }));
              if (raw.trim() === "") return;
              const num = Number(raw);
              if (Number.isFinite(num)) handleFieldChange(resolved.key, num);
            }}
            onBlur={() => {
              const raw = draftNumbers[resolved.key];
              if (raw !== undefined && raw.trim() === "") {
                const fallback =
                  typeof resolved.defaultValue === "number"
                    ? resolved.defaultValue
                    : (resolved.min ?? 0);
                handleFieldChange(resolved.key, fallback);
              }
              setDraftNumbers((prev) => {
                if (!(resolved.key in prev)) return prev;
                const next = { ...prev };
                delete next[resolved.key];
                return next;
              });
            }}
            className="studio-input mt-1.5"
          />
          {resolved.description && (
            <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
              {resolved.description}
            </p>
          )}
        </div>
      );
    }

    if (resolved.type === "textarea") {
      return (
        <div key={resolved.key} className={spanClass}>
          <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
            {resolved.label}
          </label>
          <textarea
            rows={3}
            value={String(val)}
            onChange={(e) => handleFieldChange(resolved.key, e.target.value)}
            placeholder={resolved.placeholder}
            className="studio-input mt-1.5"
          />
          {resolved.description && (
            <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
              {resolved.description}
            </p>
          )}
        </div>
      );
    }

    if (resolved.type === "secret") {
      const isShown = Boolean(revealedSecrets[resolved.key]);
      return (
        <div key={resolved.key} className={spanClass}>
          <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
            {resolved.label}
          </label>
          <div className="relative mt-1.5 flex items-center">
            <input
              type={isShown ? "text" : "password"}
              value={String(val)}
              onChange={(e) => handleFieldChange(resolved.key, e.target.value)}
              placeholder={resolved.placeholder}
              className="studio-input pr-10 font-mono text-xs"
            />
            <button
              type="button"
              onClick={() =>
                setRevealedSecrets((prev) => ({
                  ...prev,
                  [resolved.key]: !prev[resolved.key],
                }))
              }
              aria-label={isShown ? tr("Verbergen", "Hide") : tr("Anzeigen", "Show")}
              className="absolute right-2 rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 dark:text-zinc-500 dark:hover:bg-white/[0.08] dark:hover:text-zinc-200"
            >
              {isShown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {resolved.description && (
            <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
              {resolved.description}
            </p>
          )}
        </div>
      );
    }

    return (
      <div key={resolved.key} className={spanClass}>
        <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
          {resolved.label}
        </label>
        <input
          type="text"
          value={String(val)}
          onChange={(e) => handleFieldChange(resolved.key, e.target.value)}
          placeholder={resolved.placeholder}
          className="studio-input mt-1.5"
        />
        {resolved.description && (
          <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
            {resolved.description}
          </p>
        )}
      </div>
    );
  };

  if (!groups || groups.length === 0) {
    return <div className="space-y-4">{visibleFields.map((f) => renderField(f, false))}</div>;
  }

  const groupIdSet = new Set(groups.map((g) => g.id));
  const ungroupedFields = visibleFields.filter((f) => !f.group || !groupIdSet.has(f.group));

  return (
    <div className="space-y-4">
      {ungroupedFields.length > 0 && (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {ungroupedFields.map((f) => renderField(f, true))}
        </div>
      )}

      {groups.map((group) => {
        const groupFields = visibleFields.filter((f) => f.group === group.id);
        if (groupFields.length === 0) return null;
        const active = isGroupActive(group, groupFields, values);
        const isOpen = group.collapsible ? Boolean(openGroups[group.id]) : true;

        return (
          <section key={group.id} className="studio-subcard space-y-3.5 p-4">
            {group.collapsible ? (
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() =>
                  setOpenGroups((prev) => ({
                    ...prev,
                    [group.id]: !isOpen,
                  }))
                }
                className="flex w-full items-start justify-between gap-3 text-left"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-stone-700 dark:text-zinc-200">
                      {group.label}
                    </h3>
                    <span
                      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        active
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-stone-200/80 text-stone-600 dark:bg-white/[0.08] dark:text-zinc-400"
                      }`}
                    >
                      {active ? tr("Aktiv", "Active") : tr("Optional", "Optional")}
                    </span>
                  </div>
                  {group.description && (
                    <p className="mt-1 text-xs leading-relaxed text-stone-500 dark:text-zinc-400">
                      {group.description}
                    </p>
                  )}
                </div>
                <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-stone-500 transition hover:bg-stone-200/60 dark:text-zinc-400 dark:hover:bg-white/[0.08]">
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </span>
              </button>
            ) : (
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-stone-700 dark:text-zinc-200">
                  {group.label}
                </h3>
                {group.description && (
                  <p className="mt-1 text-xs leading-relaxed text-stone-500 dark:text-zinc-400">
                    {group.description}
                  </p>
                )}
              </div>
            )}

            {isOpen && (
              <div
                className={`grid grid-cols-1 gap-3.5 sm:grid-cols-2 ${
                  group.collapsible
                    ? "border-t border-stone-200/80 pt-3.5 dark:border-white/[0.08]"
                    : ""
                }`}
              >
                {groupFields.map((f) => renderField(f, true))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};
